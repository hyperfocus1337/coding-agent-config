"""Run: python3 dot_claude/commands/git/branches/scripts/test/test-survey-branches.py. Uses disposable Git repositories."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / "survey-branches.py"
FAKE_GH = """#!/bin/sh
case "$*" in $FAKE_GH_FAIL) exit 1 ;; esac
case "$*" in
  "pr list --repo "*"/origin --state open "*) printf '%s' "$FAKE_OPEN" ;;
  "pr list --repo "*"/origin --state merged --base main "*) printf '%s' "$FAKE_MERGED" ;;
  "repo view "*"/origin "*) printf '{"nameWithOwner":"acme/example","deleteBranchOnMerge":false,"viewerPermission":"ADMIN"}' ;;
  *) echo "unexpected: gh $*" >&2 ;;
esac
"""


class SurveyTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name).resolve()
        self.repo = root / "acme repo"
        self.bin = root / "bin"
        self.bin.mkdir()
        (self.bin / "gh").write_text(FAKE_GH)
        (self.bin / "gh").chmod(0o755)
        subprocess.run(["git", "init", "-q", "--bare", root / "origin"], check=True)
        subprocess.run(["git", "init", "-q", "-b", "main", self.repo], check=True)
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.invalid")
        self.git("remote", "add", "origin", str(root / "origin"))
        self.git("commit", "-q", "--allow-empty", "-m", "base")
        self.git("push", "-q", "-u", "origin", "main")
        self.git("branch", "local-contained")
        self.git("branch", "local-unmerged", self.commit("local"))
        for name in ("squashed", "continued", "no-pr", "open", "gone", "gone-squashed"):
            self.git("branch", name, self.commit(name))
            self.git("push", "-q", "-u", "origin", name)
        self.git("push", "-q", "origin", "main:reset", "main:contained-no-pr")
        self.git("push", "-q", "origin", ":gone", ":gone-squashed")
        self.open = [{"headRefName": "open", "baseRefName": "main"}]
        self.merged = [
            self.pr("squashed"),
            self.pr("gone-squashed"),
            self.pr("open"),
            self.pr("continued", "0" * 40),
            self.pr("reset", "1" * 40),
            self.pr("no-pr", cross=True),
        ]

    def git(self, *args):
        command = ["git", "-C", str(self.repo), *args]
        return subprocess.run(
            command, capture_output=True, check=True, text=True
        ).stdout.strip()

    def commit(self, message):
        return self.git("commit-tree", "main^{tree}", "-p", "main", "-m", message)

    def pr(self, name, sha=None, cross=False):
        return {
            "headRefName": name,
            "headRefOid": sha or self.git("rev-parse", name),
            "isCrossRepository": cross,
        }

    def survey(self, fail=""):
        env = {
            **os.environ,
            "PATH": f"{self.bin}:{os.environ['PATH']}",
            "FAKE_GH_FAIL": fail,
            "FAKE_OPEN": json.dumps(self.open),
            "FAKE_MERGED": json.dumps(self.merged),
        }
        out = subprocess.run(
            [sys.executable, "-B", str(SOURCE)],
            cwd=self.repo,
            env=env,
            capture_output=True,
            check=False,
            text=True,
        )
        self.assertEqual(out.stderr, "")
        rows = [line.split("\t") for line in out.stdout.splitlines() if "\t" in line]
        return out.stdout, {
            row[1]: (row[0], row[2] if row[0] != "KEEP" else "") for row in rows
        }

    def test_classifies_local_and_remote_branches(self):
        out, rows = self.survey()
        self.assertIn("prs=known", out)
        self.assertIn(
            "repo=acme/example deleteBranchOnMerge=false permission=ADMIN", out
        )
        self.assertEqual(
            rows,
            {
                "main": ("KEEP", ""),
                "local-contained": ("MERGED", "-d"),
                "local-unmerged": ("KEEP", ""),
                "squashed": ("MERGED", "-D"),
                "continued": ("KEEP", ""),
                "no-pr": ("KEEP", ""),
                "open": ("KEEP", ""),
                "gone": ("STALE", "-D"),
                "gone-squashed": ("MERGED", "-D"),
                "origin/squashed": ("REMOTE", "push"),
                "origin/reset": ("REMOTE", "push"),
                "origin/continued": ("KEEP", ""),
                "origin/no-pr": ("KEEP", ""),
                "origin/contained-no-pr": ("KEEP", ""),
                "origin/open": ("KEEP", ""),
            },
        )

    def test_without_github_no_remote_branch_is_a_candidate(self):
        out, rows = self.survey(fail="*")
        self.assertIn("prs=unknown", out)
        self.assertFalse([name for name in rows if name.startswith("origin/")])
        self.assertEqual(rows["squashed"], ("KEEP", ""))
        self.assertEqual(rows["gone-squashed"], ("STALE", "-D"))
        self.assertEqual(rows["local-contained"], ("MERGED", "-d"))

    def test_an_unpushed_local_merge_does_not_release_a_remote_branch(self):
        self.git("merge", "-q", "--no-ff", "-m", "merge", "continued")
        _, rows = self.survey()
        self.assertEqual(rows["origin/continued"], ("KEEP", ""))
        self.assertEqual(rows["continued"], ("MERGED", "-d"))

    def test_a_merged_pr_counts_only_for_its_own_branch(self):
        self.git("push", "-q", "origin", "squashed:refs/heads/unrelated")
        _, rows = self.survey()
        self.assertEqual(rows["origin/unrelated"], ("KEEP", ""))

    def test_the_count_uses_the_base_on_origin(self):
        sha = self.commit("landed")
        self.git("branch", "landed", sha)
        self.git("push", "-q", "origin", f"{sha}:main")
        out, _ = self.survey(fail="*")
        self.assertIn(f"MERGED\tlanded\t-D\t{sha}\t0\tlanded", out)

    def test_an_open_pr_protects_a_branch_that_tracks_another_remote(self):
        self.git("remote", "add", "upstream", self.git("remote", "get-url", "origin"))
        self.git("fetch", "-q", "upstream")
        self.git("branch", "backport", "open")
        self.git("branch", "-q", "--set-upstream-to=upstream/open", "backport")
        _, rows = self.survey()
        self.assertEqual(rows["backport"], ("KEEP", ""))

    def test_a_later_gh_failure_keeps_the_open_prs(self):
        self.git("push", "-q", "origin", ":open")
        self.git("branch", "open-contained", "main")
        self.open.append({"headRefName": "open-contained", "baseRefName": "main"})
        for fail, state in (("repo*", "known"), ("*merged*", "unknown")):
            with self.subTest(fail=fail):
                out, rows = self.survey(fail=fail)
                self.assertIn(f"prs={state}", out)
                self.assertNotIn("deleteBranchOnMerge", out)
                self.assertEqual(rows["open"], ("KEEP", ""))
                self.assertEqual(rows["open-contained"], ("KEEP", ""))


if __name__ == "__main__":
    unittest.main()
