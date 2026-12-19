"""Checks for catalog.py against the real catalogs. Run: python3 test/test-catalog.py"""

import contextlib
import importlib.util
import io
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "catalog", Path(__file__).parents[1] / "catalog.py"
)
assert spec and spec.loader
catalog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(catalog)


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
        try:
            code = catalog.main(list(argv))
        except SystemExit as e:
            code = e.code
    return code, out.getvalue().splitlines()


rows = catalog.rows()
entries = sum(
    len(catalog.load(skill, name)[key])
    for skill, name, key in [
        ("install-skills", "skills.json", "skills"),
        ("install-plugins", "plugins.json", "plugins"),
        ("install-mcp", "servers.json", "servers"),
    ]
)
assert len(rows) == entries
assert all(r[c] for r in rows for c in catalog.COLUMNS), "each row has every column"

code, lines = run()
assert code == 0 and len(lines) == entries + 1
assert lines[0].split()[:4] == ["KIND", "ID", "SCOPE", "STATUS"]

code, lines = run("FIGMA", "-c", "id,kind")
assert code == 0 and lines[0].split() == ["ID", "KIND"]
assert {line.split()[-1] for line in lines[1:]} == {"skill", "plugin", "mcp"}

one = next(
    r["id"]
    for r in rows
    if sum(r["id"].lower() in "\t".join(o.values()).lower() for o in rows) == 1
)
code, lines = run(one)
assert code == 0 and lines[0].split()[1] == one and len(lines) >= 4, (
    "one match prints the full row"
)
code, lines = run(one, "-c", "id")
assert lines == ["ID", one], "one match with columns prints the table"

code, lines = run("-k", "mcp", "-c", "kind,secrets")
servers = len(catalog.load("install-mcp", "servers.json")["servers"])
assert len(lines) == servers + 1 and all(line.split()[0] == "mcp" for line in lines[1:])

assert run("no-such-row-zz")[0] == 1
assert run("-k", "nope")[0] == 2
assert run("-c", "id,nope")[0] == 2
print(f"catalog: ok, {entries} rows")
