#!/usr/bin/env -S uv run --quiet --script
# /// script
# requires-python = ">=3.11"
# ///
"""Keep the versions of the tools in the three mise files equal.

host     ~/.config/mise/config.toml, from the chezmoi dotfiles repository
sandbox  mise.toml of coding-agent-sandbox
cloud    templates/bootstrap/tools/mise.toml of this repository

Usage:
  pins.py cloud [--check]            Set the cloud pins to the host versions, then lock them.
  pins.py diff                       Print the pins that differ between host and sandbox, with tabs:
                                     the file that is behind, tool, host version, sandbox version.
  pins.py align host [-- COMMAND]    Raise the pins that are behind in the host file. Then run
  pins.py align sandbox [-- COMMAND] COMMAND, and restore the file when it fails.

`update mise-align` of the dotfiles repository runs diff and align. No subcommand makes a commit.
"""

import argparse
import copy
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
TOOLS = REPO / "templates" / "bootstrap" / "tools"
# The deployed copy, not `chezmoi source-path`: chezmoi runs `cloud --check` inside an apply, where
# a second chezmoi that reads the source state waits for the state lock and fails.
HOST = Path.home() / ".config" / "mise" / "config.toml"
SANDBOX = Path.home() / "Repositories" / "agents" / "coding-agent-sandbox" / "mise.toml"
PLATFORMS = "linux-x64,linux-arm64,macos-arm64"


def warn(message):
    print(f"pins: {message}", file=sys.stderr)


# ── Read and write a mise file ────────────────────────────────────────────────
def version_of(tool):
    """The version of a [tools] value: a string, or a table with a version. None for a list."""
    value = tool.get("version") if isinstance(tool, dict) else tool
    return value if isinstance(value, str) else None


def read_pins(path) -> dict[str, str | None]:
    tools = tomllib.loads(path.read_text()).get("tools", {})
    return {key: version_of(tool) for key, tool in tools.items()}


def set_pin(text, key, new):
    """Return the TOML text with the version of one tool changed, and each other byte the same.

    tomllib cannot write. So replace each string that equals the old version in turn, and take the
    result that parses to the old data with only this pin changed.
    """
    data = tomllib.loads(text)
    old = version_of(data["tools"][key])
    expected = copy.deepcopy(data)
    if isinstance(expected["tools"][key], dict):
        expected["tools"][key]["version"] = new
    else:
        expected["tools"][key] = new
    for match in re.finditer(rf"([\"']){re.escape(old or '')}\1", text):
        candidate = f"{text[: match.start()]}{json.dumps(new)}{text[match.end() :]}"
        try:
            if tomllib.loads(candidate) == expected:
                return candidate
        except tomllib.TOMLDecodeError:
            continue
    raise SystemExit(f"pins: could not change the {key} pin from {old} to {new}")


def write(path, text):
    """Write a copy, then rename it: a failed write must not leave half a file."""
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(text)
    shutil.copymode(path, temporary)
    os.replace(temporary, path)


# ── Find the same tool in another file ────────────────────────────────────────
def read_registry() -> list[set[str]]:
    """One set for each tool that mise knows: its short name and its backends."""
    # -C / keeps a project mise.toml in the current folder out.
    command = ["mise", "-C", "/", "registry", "--json"]
    out = subprocess.run(command, check=True, stdout=subprocess.PIPE, text=True).stdout
    return [{tool["short"], *tool["backends"]} for tool in json.loads(out)]


def short(key):
    """The tool name without its backend and owner, for a tool that is not in the registry.

    github:facebook/pyrefly and pypi:pyrefly are both pyrefly. A scoped npm package and a repository
    with the name cli keep the owner, because the last part alone does not identify the tool.
    """
    name = key.split(":", 1)[-1]
    if name.startswith("@") or name.endswith("/cli"):
        return name
    return name.rsplit("/", 1)[-1]


def find(key, keys, registry):
    """The key of the same tool in keys: the same key, else the same tool in the registry, else the
    same name. None when there is no such tool."""
    if key in keys:
        return key
    aliases = set().union(*(names for names in registry if key in names))
    found = [k for k in keys if k in aliases] or [
        k for k in keys if short(k) == short(key)
    ]
    if len(found) > 1:
        raise SystemExit(f"pins: {key} has more than one match: {' '.join(found)}")
    return found[0] if found else None


# ── Host and sandbox ──────────────────────────────────────────────────────────
def numbers(version):
    """The version as numbers, or None. Only numbers with dots have a sure order: 0.0.1a9 is older
    than 0.0.1, and latest has none."""
    if version and re.fullmatch(r"\d+(\.\d+)*", version):
        return [int(part) for part in version.split(".")]
    return None


def differences():
    """(file that is behind, host key, host version, sandbox key, sandbox version) for each tool
    that both files pin to different versions."""
    host, sandbox, registry = read_pins(HOST), read_pins(SANDBOX), read_registry()
    rows, sandbox_only = [], []
    for key, theirs in sandbox.items():
        host_key = find(key, host, registry)
        if host_key is None:
            sandbox_only.append(key)
            continue
        ours = host[host_key]
        if ours == theirs:
            continue
        a, b = numbers(ours), numbers(theirs)
        if a is None or b is None:
            warn(
                f"{key} not aligned, host {ours} and sandbox {theirs} have no sure order"
            )
            continue
        # A short pin such as 26 covers 26.15.0: not a difference.
        if a[: len(b)] == b or b[: len(a)] == a:
            continue
        rows.append(("host" if a < b else "sandbox", host_key, ours, key, theirs))
    if sandbox_only:
        warn(f"no host pin found, so the sandbox pin stays: {' '.join(sandbox_only)}")
    return rows


def diff():
    for behind, _, ours, key, theirs in differences():
        print(behind, key, ours, theirs, sep="\t")
    return 0


def align(side, command):
    path = HOST if side == "host" else SANDBOX
    old = text = path.read_text()
    for behind, host_key, ours, key, theirs in differences():
        if behind == side:
            pin = (host_key, theirs) if side == "host" else (key, ours)
            text = set_pin(text, *pin)
    if text == old:
        return 0
    write(path, text)
    if not command:
        return 0
    code = 1
    try:
        code = subprocess.run(command, check=False).returncode
    finally:
        # The next run then reports the difference again.
        if code:
            write(path, old)
    return code


# ── Cloud ─────────────────────────────────────────────────────────────────────
def host_versions(cloud):
    """The host version for each cloud tool that the host has, and the tools that it does not."""
    host, registry = read_pins(HOST), read_registry()
    versions, cloud_only = {}, []
    for key in cloud:
        if key == "chezmoi":
            command = ["chezmoi", "--version"]
            out = subprocess.run(command, check=True, stdout=subprocess.PIPE, text=True)
            match = re.search(r"version v([^,\s]+)", out.stdout)
            version = match[1] if match else None
        else:
            host_key = find(key, host, registry)
            if host_key is None:
                cloud_only.append(key)
                continue
            version = host[host_key]
        if numbers(version) is None:
            raise SystemExit(f"pins: no host version for {key}: {version}")
        versions[key] = version
    return versions, cloud_only


def cloud(check):
    path = TOOLS / "mise.toml"
    pins = read_pins(path)
    versions, cloud_only = host_versions(pins)
    changes = {key: new for key, new in versions.items() if pins[key] != new}
    # Printed on each run, so that a tool that the host pins under an unknown name does not stay
    # behind without a message.
    if cloud_only:
        print(
            f"cloud-pins: no host pin found, so the cloud pin stays: {' '.join(cloud_only)}"
        )
    if not changes:
        # .chezmoiscripts/run_onchange_after_99-cloud-pins.sh.tmpl looks for "match the host".
        print("cloud-pins: the cloud pins match the host")
        return 0
    for key, new in changes.items():
        print(f"cloud-pins: {key} is {pins[key]} in the cloud and {new} on the host")
    if check:
        print(f"cloud-pins: update the cloud pins: cd {REPO} && just cloud-tools-bump")
        return 0

    text = path.read_text()
    for key, new in changes.items():
        text = set_pin(text, key, new)
    # A stop halfway must not leave new pins without a lock: the next run would see pins that match.
    with tempfile.TemporaryDirectory() as backup:
        shutil.copytree(TOOLS, backup, dirs_exist_ok=True)
        try:
            write(path, text)
            # --upgrade uses the host lockfile format. check.sh tests it with the pinned cloud mise.
            # macos-arm64: mise.lock also has the host platform. A lock without it leaves the old
            # version of a bumped tool in the file as a second entry.
            lock = ["mise", "lock", "--upgrade", "--platform", PLATFORMS]
            subprocess.run(lock, cwd=TOOLS, check=True)
        except BaseException:
            shutil.copytree(backup, TOOLS, dirs_exist_ok=True)
            warn("failed, the old cloud pins and lock are back")
            raise
    print(
        "cloud-pins: locked. Commit to a branch and open a pull request, which tests the pins"
    )
    return 0


def main(argv):
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("cloud").add_argument("--check", action="store_true")
    commands.add_parser("diff")
    align_parser = commands.add_parser("align")
    align_parser.add_argument("side", choices=["host", "sandbox"])
    align_parser.add_argument("run", nargs="*", metavar="COMMAND")
    args = parser.parse_args(argv)
    try:
        if args.command == "cloud":
            return cloud(args.check)
        if args.command == "diff":
            return diff()
        return align(args.side, args.run)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"pins: {error}") from error


if __name__ == "__main__":
    # In a pipe, print each line before the output of the commands that follow it.
    sys.stdout.reconfigure(line_buffering=True)  # pyright: ignore[reportAttributeAccessIssue]
    sys.exit(main(sys.argv[1:]))
