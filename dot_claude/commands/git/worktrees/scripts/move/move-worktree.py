"""Move the changes of a git worktree to the main worktree as uncommitted work, then remove it.

Without --move, only show what would move. Never prints file contents or .env values.
"""

import argparse
import filecmp
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

# Rebuildable, so they do not move. A directory with a CACHEDIR.TAG file also counts.
CACHES = {
    ".astro",
    ".cache",
    ".direnv",
    ".mypy_cache",
    ".next",
    ".pytest_cache",
    ".ruff_cache",
    ".turbo",
    ".venv",
    "__pycache__",
    "dist",
    "node_modules",
    "venv",
}
ENV_FILE = re.compile(r"(\.env|\.dev\.vars)(\..+)?")
ENV_KEY = re.compile(r"\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=\s*(.*)", re.DOTALL)


class Stop(RuntimeError):
    pass


def git(cwd, *args, env=None, stdin=None):
    result = subprocess.run(
        ["git", "-C", str(cwd), *args],
        check=False,
        env={**os.environ, **(env or {})},
        input=stdin,
        capture_output=True,
    )
    if result.returncode:
        raise Stop(result.stderr.decode(errors="replace").strip())
    return result.stdout


def names(output):
    return [os.fsdecode(name) for name in output.split(b"\0") if name]


def worktrees():
    found = []
    for block in git(".", "worktree", "list", "--porcelain", "-z").split(b"\0\0"):
        fields = dict((line + " ").split(" ", 1) for line in names(block))
        if "worktree" in fields:
            found.append({key: value.rstrip(" ") for key, value in fields.items()})
    return found


def find(name):
    main, *linked = worktrees()
    matches = [
        tree
        for tree in linked
        if name in (tree["worktree"], Path(tree["worktree"]).name)
        or tree.get("branch") == f"refs/heads/{name}"
        or os.path.realpath(name) == os.path.realpath(tree["worktree"])
    ]
    if len(matches) != 1:
        known = "\n".join(f"  {tree['worktree']}" for tree in linked) or "  none"
        raise Stop(
            f"{len(matches)} worktrees match {name!r}. Linked worktrees:\n{known}"
        )
    return Path(main["worktree"]), matches[0], linked


def same(source, target):
    if not os.path.lexists(source) or not os.path.lexists(target):
        return os.path.lexists(source) == os.path.lexists(target)
    if source.is_symlink() or target.is_symlink():
        both = source.is_symlink() and target.is_symlink()
        return both and os.readlink(source) == os.readlink(target)
    if not source.is_file() or not target.is_file():
        return False
    executable = (source.stat().st_mode ^ target.stat().st_mode) & stat.S_IXUSR
    return not executable and filecmp.cmp(source, target, shallow=False)


def leads_into(path, tree):
    """Whether a link in the path makes it a file of the tree."""
    return Path(os.path.realpath(path)).is_relative_to(os.path.realpath(tree))


def in_main(source, target):
    linked = source.exists() and target.exists() and source.samefile(target)
    return linked or same(source, target)


def is_cache(path):
    return path.is_dir() and (path.name in CACHES or (path / "CACHEDIR.TAG").exists())


def ignored(tree):
    """The ignored files and the ignored caches, as paths relative to the worktree."""
    output = git(
        tree,
        "--no-optional-locks",
        "status",
        "--porcelain",
        "-z",
        "--no-renames",
        "--untracked-files=all",
        "--ignored=matching",
    )
    files, caches = [], []

    def add(path):
        parents = [tree / parent for parent in path.relative_to(tree).parents][:-1]
        cache = next((p for p in [*reversed(parents), path] if is_cache(p)), None)
        if cache:
            caches.append(str(cache.relative_to(tree)))
        elif path.is_symlink() or path.is_file():
            if path.name != ".DS_Store":
                files.append(str(path.relative_to(tree)))
        elif path.is_dir():
            with os.scandir(path) as entries:
                for entry in sorted(entries, key=lambda entry: entry.name):
                    add(Path(entry.path))

    for line in names(output):
        if line.startswith("!! "):
            add(tree / line[3:].rstrip("/"))
    return files, sorted(set(caches))


def env_entries(path):
    """Each key with its full text, also when a quoted value has more than one line."""
    entries = {}
    lines = iter(path.read_text().splitlines())
    for line in lines:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = ENV_KEY.fullmatch(line)
        if not match:
            raise ValueError("has a line that is not KEY=value")
        key, value = match.groups()
        quote = value[:1]
        if quote and quote in "\"'`":
            escaped = "\\" + quote if quote != "'" else "\n"
            while quote not in value[1:].replace(escaped, ""):
                extra = next(lines, None)
                if extra is None:
                    raise ValueError("has a quote that does not close")
                value += "\n" + extra
                line += "\n" + extra
        if key in entries and entries[key][0] != value.strip():
            raise ValueError(f"defines {key} more than once, with different values")
        entries[key] = (value.strip(), line)
    return entries


def snapshot(source, base, temp):
    """Stage everything in a private index and object store. The real ones do not change."""
    # The private index gets the files on disk, so a staged version that differs would be lost.
    unstaged = names(git(source, "diff", "--name-only", "--no-renames", "-z"))
    staged = names(git(source, "diff", "--cached", "--name-only", "--no-renames", "-z"))
    both = sorted(set(unstaged) & set(staged))
    if both:
        raise Stop(
            "The staged version differs from the file on disk. Stage or unstage it first:\n"
            + "\n".join(f"  {name}" for name in both)
        )
    index = Path(temp) / "index"
    objects = Path(temp) / "objects"
    objects.mkdir(exist_ok=True)

    def git_path(name):
        return source / os.fsdecode(
            git(source, "rev-parse", "--git-path", name)
        ).rstrip("\n")

    shutil.copyfile(git_path("index"), index)
    env = {
        "GIT_INDEX_FILE": str(index),
        "GIT_OBJECT_DIRECTORY": str(objects),
        "GIT_ALTERNATE_OBJECT_DIRECTORIES": str(git_path("objects").resolve()),
    }
    git(source, "add", "--all", env=env)
    if any(
        line.startswith("160000 ")
        for line in names(git(source, "ls-files", "-sz", env=env))
    ):
        raise Stop(
            "The worktree has a submodule or a nested repository. Move it by hand."
        )
    diff = ["--literal-pathspecs", "diff-index", "--cached", "--no-renames", base]
    paths = names(git(source, *diff, "--name-only", "-z", env=env))
    tree = git(source, "write-tree", env=env)

    def patch(selected):
        options = ["-p", "--binary", "--full-index", "--no-ext-diff", "--no-textconv"]
        options += ["--no-color", "--src-prefix=a/", "--dst-prefix=b/"]
        return git(source, *diff, *options, "--", *selected, env=env)

    return paths, tree, patch


def apply(main, patch, *options):
    config = ["-c", "apply.ignoreWhitespace=no"]
    git(main, *config, "apply", "--whitespace=nowarn", *options, "-", stdin=patch)


def merge(source, main, base, name, temp):
    """The three-way merge of a file that both sides changed, and whether it is executable."""
    ours, theirs = main / name, source / name
    if any(path.is_symlink() or not path.is_file() for path in (ours, theirs)):
        raise Stop(f"{name}: main also changed it")
    entry = git(main, "--literal-pathspecs", "ls-tree", base, "--", name)
    if not entry:
        raise Stop(f"{name}: main has a different version")
    old = Path(temp) / "base"
    old.write_bytes(git(main, "cat-file", "--filters", f"{base}:{name}"))
    command = ["git", "merge-file", "-p", str(ours), str(old), str(theirs)]
    result = subprocess.run(command, check=False, capture_output=True)
    if result.returncode:
        raise Stop(f"{name}: main changed the same lines, or the file is binary")
    executable = bool(theirs.stat().st_mode & stat.S_IXUSR)
    if executable == entry.startswith(b"100755"):
        executable = bool(ours.stat().st_mode & stat.S_IXUSR)
    return result.stdout, executable


def write_merged(path, data, executable):
    path.write_bytes(data)
    mode = path.stat().st_mode
    if executable != bool(mode & stat.S_IXUSR):
        path.chmod(mode | 0o111 if executable else mode & ~0o111)


def plan_ignored(source, main, files):
    """Split the ignored files in new files, .env keys to add, and conflicts."""
    copies, env_keys, conflicts = [], {}, []
    for name in files:
        old, new = source / name, main / name
        if leads_into(new, source):
            conflicts.append(f"{name}: main has a link into the worktree")
            continue
        if in_main(old, new):
            continue
        parents = [main / parent for parent in Path(name).parents][:-1]
        if old.is_symlink():
            link = os.readlink(old)
            inside = Path(os.path.normpath(old.parent / link)).is_relative_to(source)
            if os.path.isabs(link) == inside:
                conflicts.append(f"{name}: the symlink breaks when it moves")
                continue
        if not os.path.lexists(new):
            if any(os.path.lexists(p) and not p.is_dir() for p in parents):
                conflicts.append(f"{name}: a parent folder is a file in main")
            elif any(p.is_symlink() for p in parents):
                conflicts.append(f"{name}: a parent folder is a symlink in main")
            else:
                copies.append(name)
        elif ENV_FILE.fullmatch(old.name) and old.is_file() and new.is_file():
            try:
                ours, theirs = env_entries(old), env_entries(new)
            except ValueError as error:
                conflicts.append(f"{name}: {error}")
                continue
            for key in ours.keys() & theirs.keys():
                if ours[key][0] != theirs[key][0]:
                    conflicts.append(f"{name}: {key} has a different value in main")
            missing = [key for key in ours if key not in theirs]
            if missing and any(p.is_symlink() for p in [new, *parents]):
                conflicts.append(f"{name}: main has a symlink, so add the keys by hand")
            elif missing:
                env_keys[name] = missing
        else:
            conflicts.append(f"{name}: main has a different version")
    return copies, env_keys, sorted(conflicts)


def show(title, items):
    if items:
        print(f"{title} ({len(items)}):")
        for item in items:
            print(f"  {item}")


def discarded(files, discard):
    dropped = set()
    for name in discard:
        name = os.path.normpath(name)
        matches = {f for f in files if Path(f).is_relative_to(name)}
        if not matches:
            raise Stop(f"--discard {name}: no ignored file matches")
        dropped |= matches
    return dropped


def hidden(source):
    """The files that git status leaves out: skip-worktree or assume-unchanged."""
    lines = names(git(source, "ls-files", "-vz"))
    return [line[2:] for line in lines if line[0] == "S" or line[0].islower()]


def check_source(source, tree, linked):
    if Path.cwd().resolve().is_relative_to(source.resolve()):
        raise Stop(
            "Run this from outside the worktree, because it removes that folder."
        )
    if "locked" in tree:
        raise Stop("The worktree is locked. Run git worktree unlock first.")
    for other in linked:
        path = Path(other["worktree"])
        if path != source and path.is_relative_to(source):
            raise Stop(f"Another worktree is inside this one: {path}")
    if git(source, "ls-files", "--unmerged"):
        raise Stop("The worktree has unresolved merge conflicts.")
    # Git hides edits to these files, so the move would lose them.
    if hidden(source):
        raise Stop("The worktree has skip-worktree or assume-unchanged files.")


def run(name, move, discard):
    main, tree, linked = find(name)
    source = Path(tree["worktree"])
    check_source(source, tree, linked)
    head = tree["HEAD"]
    base = git(main, "merge-base", "HEAD", head).decode().strip()
    commits = git(main, "rev-list", f"HEAD..{head}").split()
    if commits and "branch" not in tree:
        raise Stop(
            "The detached HEAD has commits of its own. Make a branch for them first."
        )

    with tempfile.TemporaryDirectory() as temp:
        paths, tree_id, make_patch = snapshot(source, base, temp)
        pending = [p for p in paths if not same(source / p, main / p)]
        # These also have changes in main. A patch can land on the wrong copy of repeated text.
        both = set(pending) & set(names(git(main, "diff", "--name-only", "-z", base)))
        files, caches = ignored(source)
        dropped = discarded(files, discard)
        files = [f for f in files if f not in dropped]
        copies, env_keys, conflicts = plan_ignored(source, main, files)
        merged = {}
        for path in sorted(both):
            try:
                merged[path] = merge(source, main, base, path, temp)
            except Stop as error:
                conflicts.append(str(error))
        only_here = [p for p in pending if p not in both]
        patch = make_patch(only_here) if only_here else b""
        if patch:
            try:
                apply(main, patch, "--check")
            except Stop as error:
                conflicts += str(error).splitlines()

        print(f"From: {source}\nTo:   {main}")
        show(
            "Changed files",
            [p + (" (main also changed it)" if p in both else "") for p in pending],
        )
        show("Ignored files", copies)
        show(
            "Keys to add",
            [f"{f}: {key}" for f, keys in env_keys.items() for key in keys],
        )
        show("Not moved, deleted with the worktree", [*caches, *sorted(dropped)])
        if commits:
            print(
                f"The branch has {len(commits)} commits. Their changes move, and the branch stays."
            )
        show("Conflicts", conflicts)
        if conflicts:
            raise Stop("Nothing changed. Resolve the conflicts first.")
        if not move:
            print("Nothing changed. Add --move to do this.")
            return

        # The patch goes last: a second run after a failed copy can then still apply it.
        for file in copies:
            (main / file).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source / file, main / file, follow_symlinks=False)
        for file, keys in env_keys.items():
            entries = env_entries(source / file)
            text = "".join(f"{entries[key][1]}\n" for key in keys)
            current = (main / file).read_text()
            with (main / file).open("a") as output:
                output.write(
                    ("\n" if current and not current.endswith("\n") else "") + text
                )
        if patch:
            apply(main, patch)
        for path, (data, executable) in merged.items():
            write_merged(main / path, data, executable)

        # Plan again. Anything new to move means that a file changed or did not arrive.
        paths, new_tree_id, _ = snapshot(source, base, temp)
        left = {p for p in paths if not same(source / p, main / p)}
        left -= {p for p in merged if (main / p).read_bytes() == merged[p][0]}
        files, _ = ignored(source)
        files = [f for f in files if f not in dropped]
        copies_left, keys_left, conflicts = plan_ignored(source, main, files)
        left |= {*copies_left, *keys_left, *conflicts}
        if left or new_tree_id != tree_id:
            show("Different after the move", sorted(left))
            raise Stop(
                "The changes are in main, but the check failed. The worktree is still there."
            )

    moved = [*copies, *env_keys]
    exposed = [f for f in moved if not is_ignored(main, f)]
    git(main, "worktree", "remove", "--force", str(source))
    print("Moved and checked. Removed the worktree.")
    show("WARNING: git does not ignore these files in main", exposed)
    if "branch" in tree and not commits:
        branch = tree["branch"].removeprefix("refs/heads/")
        try:
            git(main, "branch", "-d", branch)
            print(f"Deleted the branch {branch}.")
        except Stop as error:
            print(f"Kept the branch {branch}: {error}")


def is_ignored(main, name):
    command = ["git", "-C", str(main), "check-ignore", "-q", "--", name]
    return subprocess.run(command, check=False).returncode == 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("worktree", help="folder name, branch, or path of the worktree")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--move", action="store_true", help="move, check, and remove the worktree"
    )
    mode.add_argument(
        "--ignored",
        action="store_true",
        help="only list the ignored files that main does not have, and files whose edits git hides; exit 1 if there are any",
    )
    parser.add_argument(
        "--discard",
        action="append",
        default=[],
        metavar="PATH",
        help="do not move this ignored file or folder; the removal deletes it",
    )
    args = parser.parse_args()
    if args.ignored:
        main_tree, tree, _ = find(args.worktree)
        source = Path(tree["worktree"])
        files = [
            f
            for f in ignored(source)[0]
            if leads_into(main_tree / f, source)
            or not in_main(source / f, main_tree / f)
        ]
        show("Ignored files", files)
        # A sparse checkout has skip-worktree files that are not on disk: nothing to lose.
        flagged = [f for f in hidden(source) if os.path.lexists(source / f)]
        show("Files whose edits git hides", flagged)
        sys.exit(1 if files or flagged else 0)
    run(args.worktree, args.move, args.discard)


if __name__ == "__main__":
    try:
        main()
    except (Stop, OSError, UnicodeError) as error:
        print(error, file=sys.stderr)
        sys.exit(2)
