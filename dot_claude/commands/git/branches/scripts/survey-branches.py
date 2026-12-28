"""Print one verdict line for each local branch and each branch on origin. Changes nothing.

Used by /git:branches:cleanup. Run `git fetch --prune` first.
"""

import json
import subprocess
import sys


def git(*args):
    result = subprocess.run(
        ["git", *args], check=True, stdout=subprocess.PIPE, text=True
    )
    return result.stdout.strip()


def try_git(*args):
    return subprocess.run(["git", *args], capture_output=True, check=False, text=True)


def gh(*args):
    result = subprocess.run(
        ["gh", *args], check=True, stdout=subprocess.PIPE, text=True
    )
    return json.loads(result.stdout)


def exists(ref):
    return try_git("rev-parse", "--verify", "--quiet", ref).returncode == 0


def refs(prefix, *fields):
    template = "%00".join(f"%({field})" for field in fields)
    lines = git("for-each-ref", f"--format={template}", prefix).splitlines()
    return [line.split("\0") for line in lines]


def contained(sha, bases):
    """One of the bases contains the commit."""
    return any(
        try_git("merge-base", "--is-ancestor", sha, base).returncode == 0
        for base in bases
    )


def find_base():
    head = try_git("symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD")
    default = head.stdout.strip().removeprefix("origin/")
    for name in (default, "main", "master"):
        if name and exists(f"refs/heads/{name}"):
            return name
    return ""


class PullRequests:
    """The PRs of the repository of origin. The default repository of gh can be another one."""

    def __init__(self, base):
        self.known = False
        self.open = set()
        self.merged_names = set()
        self.merged_heads = set()
        self.settings = ""
        if not base:
            return
        try:
            self.load(git("remote", "get-url", "origin"), base)
        except FileNotFoundError:
            print("gh is not installed", file=sys.stderr)
        except (subprocess.CalledProcessError, json.JSONDecodeError):
            pass  # gh printed the error. The results of the earlier queries stay.

    def load(self, url, base):
        """Store each result before the next query, so that a failure keeps the open PRs."""
        # The default limit is 30, and a missing open PR loses its protection.
        opened = gh(
            *("pr", "list", "--repo", url, "--state", "open"),
            *("--limit", "1000000", "--json", "headRefName,baseRefName"),
        )
        self.open = {pr[key] for pr in opened for key in ("headRefName", "baseRefName")}
        merged = gh(
            *("pr", "list", "--repo", url, "--state", "merged", "--base", base),
            *("--limit", "1000"),
            *("--json", "headRefName,headRefOid,isCrossRepository"),
        )
        for pr in merged:
            if not pr["isCrossRepository"]:
                self.merged_names.add(pr["headRefName"])
                self.merged_heads.add((pr["headRefName"], pr["headRefOid"]))
        self.known = True
        repo = gh(
            *("repo", "view", url),
            *("--json", "nameWithOwner,deleteBranchOnMerge,viewerPermission"),
        )
        delete = json.dumps(repo["deleteBranchOnMerge"])
        self.settings = (
            f"repo={repo['nameWithOwner']} deleteBranchOnMerge={delete}"
            f" permission={repo['viewerPermission']}"
        )

    def merged(self, name, sha, bases):
        """The commit is the head of a merged PR of this branch, or the branch had a merged PR and
        one of the bases contains the commit."""
        return (name, sha) in self.merged_heads or (
            name in self.merged_names and contained(sha, bases)
        )


def survey_local(base, bases, current, prs):
    fields = (
        *("refname:lstrip=2", "upstream", "upstream:remoteref", "upstream:track"),
        *("objectname", "contents:subject"),
    )
    for branch, upstream, remote_ref, track, sha, subject in refs(
        "refs/heads", *fields
    ):
        if branch in (current, base):
            yield "KEEP", branch, "current or default branch"
            continue
        remote_name = remote_ref.removeprefix("refs/heads/") or branch
        ahead, flag = "?", "-D"
        if base:
            ahead = git("rev-list", "--count", sha, "--not", *bases)
            if contained(sha, [f"refs/heads/{base}"]):
                flag = "-d"
        if remote_name in prs.open:
            yield "KEEP", branch, "open PR"
        elif prs.merged(remote_name, sha, bases) or (
            not upstream and contained(sha, bases)
        ):
            yield "MERGED", branch, flag, sha, ahead, subject
        elif track == "[gone]":
            yield "STALE", branch, "-D", sha, ahead, subject
        elif upstream:
            reason = "remote branch still exists, no merged PR for this tip"
            yield "KEEP", branch, reason
        elif not base:
            yield "KEEP", branch, "no default branch to compare against"
        else:
            yield "KEEP", branch, f"not merged into {base}, ahead by {ahead}"


def survey_origin(base, origin_base, prs):
    fields = ("refname:lstrip=3", "objectname", "contents:subject")
    for branch, sha, subject in refs("refs/remotes/origin", *fields):
        if branch in ("HEAD", base):
            continue
        if branch in prs.open:
            yield "KEEP", f"origin/{branch}", "open PR"
        elif prs.merged(branch, sha, [origin_base]):
            ahead = git("rev-list", "--count", f"{origin_base}..{sha}")
            yield "REMOTE", f"origin/{branch}", "push", sha, ahead, subject
        else:
            yield "KEEP", f"origin/{branch}", "no merged PR for this tip"


def main():
    base = find_base()
    current = git("branch", "--show-current")
    origin_base = f"refs/remotes/origin/{base}"
    bases = [ref for ref in (f"refs/heads/{base}", origin_base) if base and exists(ref)]
    prs = PullRequests(base)

    state = "known" if prs.known else "unknown"
    print(
        f"base={base or 'none found'} current={current or 'detached HEAD'} prs={state}"
    )
    if prs.settings:
        print(prs.settings)
    for row in survey_local(base, bases, current, prs):
        print(*row, sep="\t")
    if prs.known and origin_base in bases:
        for row in survey_origin(base, origin_base, prs):
            print(*row, sep="\t")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(f"{' '.join(error.cmd)} failed with exit code {error.returncode}")
