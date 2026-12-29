"""Checks for pins.py with scratch files. mise and chezmoi are stubs, so it needs no network.
Run: python3 scripts/cloud/test/test-pins.py"""

import contextlib
import importlib.util
import io
import os
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "pins", Path(__file__).parents[1] / "pins.py"
)
assert spec and spec.loader
pins = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pins)

tmp = tempfile.TemporaryDirectory()
root = Path(tmp.name)
vars(pins).update(
    HOST=root / "host.toml", SANDBOX=root / "sandbox.toml", TOOLS=root / "tools"
)
pins.TOOLS.mkdir()
cloud_toml, lock = pins.TOOLS / "mise.toml", pins.TOOLS / "mise.lock"

stubs = {
    "chezmoi": "echo 'chezmoi version v2.0.0, commit example'",
    "mise": """case "$*" in
  *registry*) echo '[{"short": "shfmt", "backends": ["aqua:mvdan/sh"]},
    {"short": "ast-grep", "backends": ["aqua:ast-grep/ast-grep", "pypi:ast-grep-cli"]}]' ;;
  lock*) echo new >mise.lock; exit "${LOCK_EXIT:-0}" ;;
esac""",
}
(root / "bin").mkdir()
for name, body in stubs.items():
    (root / "bin" / name).write_text(f"#!/bin/sh\n{body}\n")
    (root / "bin" / name).chmod(0o755)
os.environ["PATH"] = f"{root / 'bin'}:{os.environ['PATH']}"


def run(*argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        try:
            code = pins.main(list(argv))
        except SystemExit as e:
            code = e.code
    return code, out.getvalue().splitlines(), err.getvalue()


# ── set_pin changes one version and keeps each other byte ─────────────────────
for before, after in [
    ('acme = "1.0"  # note', 'acme = "2.0"  # note'),
    ("acme = '1.0'", 'acme = "2.0"'),
    (
        'acme = { os = ["linux"], version = "1.0" }',
        'acme = { os = ["linux"], version = "2.0" }',
    ),
    (
        '[tools.acme]\nversion = "1.0"\nurl = "x"',
        '[tools.acme]\nversion = "2.0"\nurl = "x"',
    ),
    (
        '# acme = "1.0"\nb = "1.0"\nacme = "1.0"',
        '# acme = "1.0"\nb = "1.0"\nacme = "2.0"',
    ),
    (
        'acme = "1.0"\n[settings]\nacme = "1.0"',
        'acme = "2.0"\n[settings]\nacme = "1.0"',
    ),
]:
    assert (
        pins.set_pin(f"[tools]\n{before}\n", "acme", "2.0") == f"[tools]\n{after}\n"
    ), before

# ── find ──────────────────────────────────────────────────────────────────────
registry = pins.read_registry()
for key, keys, expected in [
    ("acme", ["npm:acme", "acme"], "acme"),
    ("aqua:mvdan/sh", ["shfmt"], "shfmt"),
    ("aqua:ast-grep/ast-grep", ["pypi:ast-grep-cli"], "pypi:ast-grep-cli"),
    ("github:facebook/pyrefly", ["pypi:pyrefly"], "pypi:pyrefly"),
    ("npm:@acme/cli", ["npm:@example/cli"], None),
    ("aqua:acme/cli", ["github:example/cli"], None),
]:
    assert pins.find(key, keys, registry) == expected, key
try:
    pins.find("aqua:acme/tool", ["npm:tool", "pypi:tool"], registry)
    raise AssertionError("two matches must stop the script")
except SystemExit:
    pass

# ── diff and align ────────────────────────────────────────────────────────────
HOST = """[tools]
node = "26.15.0"
shfmt = "3.2.0"
"npm:example" = { version = "2.0.0", with = ["x"] }
hostonly = "1.0.0"
pre = "0.0.1a9"
"""
SANDBOX = """[tools]
node = "26"
"aqua:mvdan/sh" = "3.10.0"
"npm:example" = { os = ["linux"], version = "1.9.9" }
sandboxonly = "1.0.0"
pre = "0.0.1"
"""
pins.HOST.write_text(HOST)
pins.SANDBOX.write_text(SANDBOX)
code, lines, err = run("diff")
assert code == 0
assert lines == [
    "host\taqua:mvdan/sh\t3.2.0\t3.10.0",
    "sandbox\tnpm:example\t2.0.0\t1.9.9",
]
assert "pre not aligned" in err and "sandbox pin stays: sandboxonly" in err

assert run("align", "host", "--", "sh", "-c", "exit 3")[0] == 3
assert pins.HOST.read_text() == HOST, "a failed command restores the file"
marker = root / "marker"
assert run("align", "host", "--", "touch", str(marker))[0] == 0 and marker.exists()
assert pins.HOST.read_text() == HOST.replace("3.2.0", "3.10.0")
assert run("align", "sandbox")[0] == 0
assert pins.SANDBOX.read_text() == SANDBOX.replace("1.9.9", "2.0.0")
assert run("diff")[1] == []
marker.unlink()
assert run("align", "host", "--", "touch", str(marker))[0] == 0
assert not marker.exists(), "no difference runs no command"

# ── cloud ─────────────────────────────────────────────────────────────────────
CLOUD = """[tools]
chezmoi = "1.0.0"
# A comment that stays.
"aqua:mvdan/sh" = "3.1.0"
"npm:@acme/cli" = "0.0.1"
"""
cloud_toml.write_text(CLOUD)
lock.write_text("old\n")
code, lines, _ = run("cloud", "--check")
assert code == 0 and sum(" in the cloud and " in line for line in lines) == 2
assert any(line.endswith("the cloud pin stays: npm:@acme/cli") for line in lines)
assert cloud_toml.read_text() == CLOUD, "--check changes nothing"

os.environ["LOCK_EXIT"] = "1"
assert run("cloud")[0] not in (0, None)
assert cloud_toml.read_text() == CLOUD and lock.read_text() == "old\n", (
    "a failed lock restores"
)
del os.environ["LOCK_EXIT"]

assert run("cloud")[0] == 0
assert cloud_toml.read_text() == CLOUD.replace("1.0.0", "2.0.0").replace(
    "3.1.0", "3.10.0"
)
assert lock.read_text() == "new\n"
assert run("cloud")[1][-1] == "cloud-pins: the cloud pins match the host"

pins.SANDBOX.unlink()
assert "sandbox.toml" in str(run("diff")[0]), "a missing file is an error"
print("ok")
