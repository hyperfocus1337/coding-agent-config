"""Print the skill, plugin, and MCP catalogs of the install-* skills as one table.

Usage: catalog.py [FILTER] [-k KIND] [-c COLUMNS] [--pick]
FILTER keeps the rows that contain it in any field, in any letter case. One match prints the
full row, unless -c names columns. Exit 1 if no row matches.
"""

import argparse
import json
import shutil
import subprocess
import sys
import textwrap
from collections.abc import Sequence
from pathlib import Path

SKILLS_DIR = Path(__file__).resolve().parents[2] / "dot_claude" / "skills"
COLUMNS = ["kind", "id", "scope", "status", "use", "why", "channel", "secrets"]
HEADS = {"use": "USE WHEN"}
DEFAULT = "kind,id,scope,status,use"


def load(skill, name):
    return json.loads((SKILLS_DIR / skill / "assets" / name).read_text())


def rows() -> list[dict[str, str]]:
    """One dict per catalog entry, with a value for each name in COLUMNS."""
    out = []
    for s in load("install-skills", "skills.json")["skills"]:
        names = f"Skills: {', '.join(s['skills'])}. " if "skills" in s else ""
        why = names + s["why"]
        out.append(
            [
                "skill",
                s["id"],
                s["scope"],
                s["status"],
                s["use_when"],
                why,
                s["channel"],
                "-",
            ]
        )
    for p in load("install-plugins", "plugins.json")["plugins"]:
        out.append(
            [
                "plugin",
                p["id"],
                p["scope"],
                p["status"],
                p["use_when"],
                p["why"],
                "-",
                "-",
            ]
        )
    # servers.json has no scope, status, or use_when: every server is project-scoped.
    for key, m in load("install-mcp", "servers.json")["servers"].items():
        why = f"{m['notes']} Docs: {m['docs']}"
        secrets = ",".join(m["secrets"]) or "-"
        out.append(["mcp", key, "project", "-", m["summary"], why, "-", secrets])
    return [dict(zip(COLUMNS, r)) for r in out]


def table(matches: list[dict[str, str]], columns: Sequence[str]) -> str:
    lines = [[HEADS.get(c, c.upper()) for c in columns]] + [
        [r[c] for c in columns] for r in matches
    ]
    widths = [max(len(line[i]) for line in lines) for i in range(len(columns))]
    return "\n".join(
        "  ".join(cell.ljust(w) for cell, w in zip(line, widths)).rstrip()
        for line in lines
    )


def detail(row):
    width = shutil.get_terminal_size().columns
    head = f"{row['kind']} {row['id']} ({row['scope']}, {row['status']})"
    return "\n".join([head, row["use"], "", textwrap.fill(row["why"], width)])


def pick(matches):
    """Choose a row in fzf, with its reason in the preview, and return its id."""
    lines = "\n".join("\t".join(r[c] for c in COLUMNS) for r in matches)
    fzf = subprocess.run(
        ["fzf", "--delimiter", "\t", "--with-nth", "1,2,5", "--preview-window", "down,50%,wrap",
         "--preview", 'printf "%s\\n\\n" {2} {5} {6}'],
        input=lines, stdout=subprocess.PIPE, text=True, check=False,
    )  # fmt: skip
    # fzf exits 130 when the user cancels: that is not an error here.
    return fzf.stdout.split("\t")[1] if fzf.stdout else None


def main(argv=None):
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument(
        "filter", nargs="?", default="", help="keep the rows that contain this"
    )
    parser.add_argument(
        "-k", "--kind", choices=["skill", "plugin", "mcp"], help="keep one kind"
    )
    parser.add_argument(
        "-c",
        "--columns",
        help=f"comma list of {','.join(COLUMNS)} (default: {DEFAULT})",
    )
    parser.add_argument(
        "--pick", action="store_true", help="choose a row in fzf and print its id"
    )
    args = parser.parse_args(argv)

    columns = (args.columns or DEFAULT).split(",")
    unknown = [c for c in columns if c not in COLUMNS]
    if unknown:
        parser.error(f"unknown column: {unknown[0]} (use {','.join(COLUMNS)})")

    needle = args.filter.lower()
    matches = [
        r
        for r in rows()
        if args.kind in (None, r["kind"]) and needle in "\t".join(r.values()).lower()
    ]
    if not matches:
        print(f"no catalog row contains: {args.filter}", file=sys.stderr)
        return 1
    if args.pick:
        chosen = pick(matches)
        if chosen:
            print(chosen)
    elif len(matches) == 1 and args.filter and not args.columns:
        print(detail(matches[0]))
    else:
        print(table(matches, columns))
    return 0


if __name__ == "__main__":
    sys.exit(main())
