"""Run: python3 dot_claude/commands/git/worktrees/scripts/move/test/test-move-worktree.py. Uses disposable Git repositories."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / "move-worktree.py"


class MoveTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.main = Path(tmp.name).resolve() / "acme repo"
        self.main.mkdir()
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.invalid")
        self.write(
            self.main, ".gitignore", ".env\nstate/\nnode_modules/\n/.worktrees/\n"
        )
        self.write(self.main, "shared", "".join(f"{n}\n" for n in range(20)))
        self.write(self.main, "old", "old\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "base")
        self.tree = self.main / ".worktrees" / "example"
        self.git("worktree", "add", "-q", "-b", "feat/example", str(self.tree))

    def git(self, *args, cwd=None):
        command = ["git", "-C", str(cwd or self.main), *args]
        return subprocess.run(
            command, capture_output=True, check=True, text=True
        ).stdout

    def write(self, root, name, text):
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text)

    def run_script(self, *args, code=0, cwd=None):
        result = subprocess.run(
            [sys.executable, "-B", str(SOURCE), *args],
            cwd=cwd or self.main,
            capture_output=True,
            check=False,
            text=True,
        )
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
        return result.stdout + result.stderr

    def assert_untouched(self, status=""):
        self.assertTrue(self.tree.is_dir())
        self.assertEqual(self.git("status", "--porcelain"), status)

    def test_moves_everything_and_removes_the_worktree(self):
        numbers = [f"{n}\n" for n in range(20)]
        self.write(self.main, "shared", "".join(["main\n", *numbers[1:]]))
        self.write(self.tree, "shared", "".join([*numbers[:-1], "tree\n"]))
        self.write(self.tree, "new dir/new", "new\n")
        (self.tree / "binary").write_bytes(b"\0\xff\0")
        (self.tree / "old").unlink()
        self.write(self.tree, "state/a.tfstate", "secret-state\n")
        self.write(self.tree, "node_modules/pkg/index.js", "cache\n")
        self.write(self.main, ".env", "SHARED=1")
        self.write(self.tree, ".env", 'SHARED=1\nexport TOKEN="secret-a\nsecret-b"\n')
        before = self.git("status", "--porcelain")

        preview = self.run_script("example")
        self.assertIn(".env: TOKEN", preview)
        self.assertIn("node_modules", preview)
        self.assert_untouched(before)
        self.assertFalse((self.main / "state").exists())

        output = self.run_script("feat/example", "--move")
        self.assertNotIn("secret-", preview + output)
        self.assertEqual(
            (self.main / "shared").read_text(),
            "".join(["main\n", *numbers[1:-1], "tree\n"]),
        )
        self.assertEqual((self.main / "new dir/new").read_text(), "new\n")
        self.assertEqual((self.main / "binary").read_bytes(), b"\0\xff\0")
        self.assertFalse((self.main / "old").exists())
        self.assertEqual((self.main / "state/a.tfstate").read_text(), "secret-state\n")
        self.assertEqual(
            (self.main / ".env").read_text(),
            'SHARED=1\nexport TOKEN="secret-a\nsecret-b"\n',
        )
        self.assertFalse((self.main / "node_modules").exists())
        self.assertFalse(self.tree.exists())
        self.assertEqual(self.git("branch", "--format=%(refname:short)"), "main\n")
        self.assertEqual(self.git("diff", "--cached", "--name-only"), "")

    def test_conflicts_stop_before_any_write(self):
        cases = {
            "shared": ("main\n", "tree\n", "shared"),
            "untracked": ("main\n", "tree\n", "untracked"),
            "state/a": ("main\n", "tree\n", "state/a"),
            ".env": ("KEY=main-value\n", "KEY=tree-value\n", ".env: KEY"),
        }
        for name, (ours, theirs, message) in cases.items():
            with self.subTest(name):
                self.write(self.main, name, ours)
                self.write(self.tree, name, theirs)
                self.write(self.tree, "state/other", "other\n")
                before = self.git("status", "--porcelain")
                output = self.run_script("example", "--move", code=2)
                self.assertIn(message, output)
                self.assertNotIn("-value", output)
                self.assertEqual((self.main / name).read_text(), ours)
                self.assertFalse((self.main / "state/other").exists())
                self.assert_untouched(before)
                for root in (self.main, self.tree):
                    self.git("clean", "-fdxq", "-e", ".worktrees", cwd=root)
                    self.git("checkout", "-q", ".", cwd=root)

    def test_discard_drops_a_conflicting_ignored_file(self):
        self.write(self.main, "state/a", "main\n")
        self.write(self.tree, "state/a", "tree\n")
        self.run_script("example", "--move", "--discard", "state")
        self.assertEqual((self.main / "state/a").read_text(), "main\n")
        self.assertFalse(self.tree.exists())

    def test_commits_move_and_the_branch_stays(self):
        self.write(self.tree, "committed", "yes\n")
        self.git("add", "-A", cwd=self.tree)
        self.git("commit", "-qm", "work", cwd=self.tree)
        self.run_script("example", "--move")
        self.assertEqual(self.git("status", "--porcelain"), "?? committed\n")
        self.assertIn("feat/example", self.git("branch"))

    def test_link_to_main_is_not_a_conflict(self):
        self.write(self.main, ".env", "KEY=1\n")
        (self.tree / ".env").symlink_to("../../.env")
        self.run_script("example", "--move")
        self.assertEqual((self.main / ".env").read_text(), "KEY=1\n")

    def test_warns_when_main_does_not_ignore_a_moved_file(self):
        self.write(self.main, ".gitignore", "/.worktrees/\n")
        self.write(self.tree, "state/a", "tree\n")
        self.assertIn("WARNING", self.run_script("example", "--move"))

    def test_refuses_unsafe_worktrees(self):
        self.run_script("example", "--move", code=2, cwd=self.tree)
        self.run_script("missing", "--move", code=2)
        self.run_script(str(self.main), "--move", code=2)
        self.git("update-index", "--skip-worktree", "old", cwd=self.tree)
        self.run_script("example", "--move", code=2)
        self.git("update-index", "--no-skip-worktree", "old", cwd=self.tree)
        self.git("worktree", "lock", str(self.tree))
        self.run_script("example", "--move", code=2)
        self.assert_untouched()

    def test_staged_version_that_differs_from_disk_stops(self):
        self.write(self.tree, "old", "staged\n")
        self.git("add", "old", cwd=self.tree)
        self.write(self.tree, "old", "old\n")
        self.assertIn("old", self.run_script("example", "--move", code=2))
        self.assert_untouched()

    def test_same_edit_near_repeated_text_is_a_conflict(self):
        block = "a\nb\nc\nX\nd\ne\nf\n"
        text = "top\n" * 5 + block + block
        self.write(self.main, "shared", text)
        self.git("commit", "-qam", "blocks")
        self.git("reset", "-q", "--hard", "main", cwd=self.tree)
        self.write(self.main, "shared", text.replace("X", "main", 1))
        self.write(self.tree, "shared", text.replace("X", "tree", 1))
        self.assertIn("shared", self.run_script("example", "--move", code=2))
        self.assertEqual((self.main / "shared").read_text().count("tree"), 0)
        self.assertTrue(self.tree.is_dir())

    def test_merge_keeps_the_executable_bit(self):
        numbers = [f"{n}\n" for n in range(20)]
        self.write(self.main, "shared", "".join(["main\n", *numbers[1:]]))
        self.write(self.tree, "shared", "".join([*numbers[:-1], "tree\n"]))
        (self.tree / "shared").chmod(0o755)
        self.run_script("example", "--move")
        self.assertTrue((self.main / "shared").stat().st_mode & 0o100)

    def test_links_in_main_stop_the_move(self):
        self.write(self.tree, ".env", "KEY=1\n")
        (self.main / ".env").symlink_to(self.tree / ".env")
        self.assertIn(".env", self.run_script("example", "--move", code=2))
        self.assertIn(".env", self.run_script("example", "--ignored", code=1))
        (self.main / ".env").unlink()
        self.write(self.main.parent, "outside", "OTHER=1\n")
        (self.main / ".env").symlink_to("../outside")
        self.assertIn("symlink", self.run_script("example", "--move", code=2))
        self.assertEqual((self.main.parent / "outside").read_text(), "OTHER=1\n")
        (self.main / ".env").unlink()
        self.write(self.main, ".gitignore", ".env\nstate\n/.worktrees/\n")
        (self.main / "state").symlink_to("..")
        self.write(self.tree, "state/data", "x\n")
        self.assertIn("state/data", self.run_script("example", "--move", code=2))
        self.assertFalse((self.main.parent / "data").exists())

    def test_duplicate_env_keys_stop_the_move(self):
        self.write(self.main, ".env", "KEY=two\n")
        self.write(self.tree, ".env", "KEY=one\nKEY=two\n")
        output = self.run_script("example", "--move", code=2)
        self.assertIn(".env: defines KEY more than once", output)
        self.assertNotIn("=one", output)
        self.assert_untouched()

    def test_ignored_reports_hidden_edits(self):
        self.git("update-index", "--assume-unchanged", "old", cwd=self.tree)
        self.assertIn("old", self.run_script("example", "--ignored", code=1))
        self.git("update-index", "--no-assume-unchanged", "old", cwd=self.tree)
        self.git("update-index", "--skip-worktree", "old", cwd=self.tree)
        (self.tree / "old").unlink()
        self.assertEqual(self.run_script("example", "--ignored"), "")

    def test_ignored_lists_only_files_that_a_removal_loses(self):
        self.write(self.tree, "node_modules/pkg/index.js", "cache\n")
        self.assertEqual(self.run_script(str(self.tree), "--ignored"), "")
        self.write(self.main, "state/a", "same\n")
        self.write(self.tree, "state/a", "same\n")
        self.assertEqual(self.run_script("example", "--ignored"), "")
        self.write(self.tree, "state/a", "tree\n")
        self.assertIn("state/a", self.run_script("example", "--ignored", code=1))


if __name__ == "__main__":
    unittest.main()
