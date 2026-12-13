#!/usr/bin/env bash
# Self-check of facts.sh on a fake upstream repository with the releases
# 0.1.0 and 0.2.0, a fake repository with the extension alpha and the
# hook adapter of guard, and stubs of check.sh, package.sh and tsc.
# alpha uses an event and an import that 0.2.0 does not have, and a
# member of pi that no release has.  Its helper has a dynamic import, an
# import type and a call with a type argument.  The adapter of guard
# imports core.ts.  The installed pi is 0.1.0, and the first commit of
# the units is between the two releases.
#
# Usage: .claude/skills/pi-extension-review/scripts/test.sh
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT

commit() { git -C "$1" add -A && git -C "$1" -c user.name=t -c user.email=t@t commit -qm "$2"; }

u=$t/upstream
p=$u/packages/coding-agent
mkdir -p "$p"/{docs/images,examples/extensions,src/core/extensions} "$u/packages/tui/src"
git -C "$u" init -q
printf '# Changelog\n\n## [0.1.0] - 2026-01-01\n- first\n' >"$p/CHANGELOG.md"
echo 'rule a' >"$p/docs/extensions.md"
echo 'tui a' >"$p/docs/tui.md"
echo 'png' >"$p/docs/images/x.png"
echo 'old' >"$p/examples/extensions/hello.ts"
cat >"$p/src/core/extensions/types.ts" <<'EOF'
export interface ExtensionAPI {
  on(event: "session_start" | "gone_event", handler: (event: unknown, ctx: { cwd: string; ui: { notify(text: string): void } }) => void): void;
  registerCommand(name: string, options: object): void;
}
EOF
echo 'export { Gone, type ExtensionAPI } from "./core/extensions/types.ts";' >"$p/src/index.ts"
echo 'export { Text } from "./text.ts";' >"$u/packages/tui/src/index.ts"
commit "$u" v0.1.0 && git -C "$u" tag v0.1.0
printf '# Changelog\n\n## [0.2.0] - 2026-02-01\n\n### Fixed\n\n- second ([#1](https://example.com/1))\n\n## [0.1.0] - 2026-01-01\n- first\n' >"$p/CHANGELOG.md"
echo 'rule b' >>"$p/docs/extensions.md"
echo 'new' >"$p/examples/extensions/hello.ts"
sed -i.bak 's/ | "gone_event"//' "$p/src/core/extensions/types.ts" && rm "$p/src/core/extensions/types.ts.bak"
echo 'export { type ExtensionAPI } from "./core/extensions/types.ts";' >"$p/src/index.ts"
commit "$u" v0.2.0 && git -C "$u" tag v0.2.0
git clone -q --bare "$u" "$t/mirror.git"

r=$t/root
a=$r/dot_pi/agent/extensions/alpha
mkdir -p "$a/test" "$r/dot_claude/hooks/guard" "$r/scripts/check/pi" "$t/pkg" "$t/bin"
git -C "$r" init -q
cat >"$a/index.ts" <<'EOF'
import {
  Gone,
  type ExtensionAPI as API,
} from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { other } from "@acme/other";

// The adapter of the hook is pi.ts.
export default function (pi: API) {
  pi.on("session_start", (_event, ctx) => ctx.ui.notify(ctx.cwd));
  pi.on(
    "gone_event",
    () => new Gone(Text, other),
  );
  pi.registerCommand("alpha", {});
}
EOF
cat >"$a/helper.ts" <<'EOF'
export const send = (pi) => pi.sendMessage("x");
export async function late(pi) {
  const { Text, Late: renamed } =
    await import("@earendil-works/pi-tui");
  type Typed = typeof import("@earendil-works/pi-coding-agent").Typed;
  pi.appendEntry<{ id: string }>("x", { id: renamed.name + Text.name });
}
EOF
echo 'pi.onlyInTheTest();' >"$a/test/check.ts"
cat >"$r/dot_claude/hooks/guard/pi.ts" <<'EOF'
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  verdict,
  type Why,
} from "./core.ts";
export default (pi: ExtensionAPI) => pi.on("session_start", (): Why => verdict());
EOF
echo 'export type Why = string; export const verdict = (): Why => "";' >"$r/dot_claude/hooks/guard/core.ts"
cat >"$r/scripts/check/pi/check.sh" <<'EOF'
#!/usr/bin/env bash
echo checked
exit "$FAKE_CHECK"
EOF
printf '#!/usr/bin/env bash\necho "%s"\n' "$t/pkg" >"$r/scripts/check/pi/package.sh"
echo '{"version":"0.1.0"}' >"$t/pkg/package.json"
cat >"$t/bin/tsc" <<'EOF'
#!/usr/bin/env bash
echo "pi.ts(2,1): error TS2305: Module has no exported member 'Gone'."
exit 2
EOF
chmod +x "$r/scripts/check/pi"/*.sh "$t/bin/tsc"
GIT_COMMITTER_DATE=2026-01-15T12:00:00 commit "$r" units

export PATH=$t/bin:$PATH PI_EXTENSION_REVIEW_ROOT=$r PI_EXTENSION_REVIEW_MIRROR=$t/mirror.git FAKE_CHECK=0

fail=0
is() { # is WHAT GOT WANT
  if [[ $2 == "$3" ]]; then echo "ok   $1"; else
    echo "FAIL $1: got '$2', want '$3'"
    fail=1
  fi
}
row() { grep "^$1	" "$2/summary.txt" | cut -f 1,3,4 || true; }

o=$t/out
"$here/facts.sh" "$o" >/dev/null
is "baseline from the first commit" "$(grep '^baseline' "$o/summary.txt")" "baseline: 0.1.0 (the release before the first unit, 2026-01-15)"
is "changelog after the baseline" "$(grep -c -e second -e first "$o/changelog.md")" 1
is "entry of the changelog" "$(cat "$o/changelog-entries.txt")" "0.2.0	Fixed	second (#1)"
is "count of the entries" "$(grep '^changelog entries' "$o/summary.txt")" "changelog entries: 1"
is "release after the baseline" "$(grep '^releases after' "$o/summary.txt")" "releases after the baseline: 1"
is "commit of the units" "$(grep '^commit' "$o/summary.txt")" "commit: $(git -C "$r" rev-parse --short HEAD)"
is "imports of the hook adapter" "$(cat "$o/imports/hook-guard.txt")" "./core.ts: verdict, type Why"
is "every unit changed without an earlier review" "$(paste -sd, "$o/units-changed.txt")" "alpha,hook-guard"
is "new rule in the diff" "$(grep -c '^+rule b' "$o/rules.diff")" 1
is "removed event in the diff" "$(grep -c '^-.*gone_event' "$o/rules.diff")" 1
is "changed example" "$(grep -c '^M	examples/extensions/hello.ts$' "$o/changed.txt")" 1
is "newest example" "$(cat "$o/guide/examples/extensions/hello.ts")" new
is "guide without images" "$([[ -e $o/guide/docs/tui.md && ! -e $o/guide/docs/images ]] && echo yes || echo no)" yes
is "names of the extension" "$(paste -sd, "$o/api/alpha.txt")" "ctx.cwd,ctx.ui,ctx.ui.notify,event gone_event,event session_start,import ExtensionAPI,import Gone,import Late,import Text,import Typed,pi.appendEntry,pi.on,pi.registerCommand,pi.sendMessage"
is "row of the extension" "$(row alpha "$o")" "alpha	14	event gone_event,import Gone,import Late,import Typed,pi.appendEntry,pi.sendMessage"
is "row of the hook adapter" "$(row hook-guard "$o")" "hook-guard	3	-"
is "installed version differs" "$(grep '^installed' "$o/summary.txt")" "installed: 0.1.0, so check/ describes 0.1.0, not 0.2.0"
is "check passed" "$(grep '^check of' "$o/summary.txt")" "check of the extensions: passed"
is "tsc failed" "$(grep '^tsc of' "$o/summary.txt")" "tsc of the hook adapters: FAILED"
is "tsc errors" "$(grep -c 'error TS2305' "$o/check/hooks.txt")" 1

FAKE_CHECK=1 "$here/facts.sh" "$o-2" >/dev/null
is "check failed" "$(grep '^check of' "$o-2/summary.txt")" "check of the extensions: FAILED"

mkdir -p "$r/dot_pi/agent/docs/extension-reviews"
touch "$r/dot_pi/agent/docs/extension-reviews"/{0.1.0,0.2.0,0.2.0-2}.md
"$here/facts.sh" "$o-3" >/dev/null
is "baseline from the newest report" "$(grep '^baseline' "$o-3/summary.txt")" "baseline: 0.2.0 (earlier review)"
is "newest report" "$(grep '^earlier review' "$o-3/summary.txt" | sed 's|.*/||')" "0.2.0-2.md, not committed"
is "empty changelog at the newest release" "$(wc -c <"$o-3/changelog.md" | tr -d ' ')" 0
is "no release after the baseline" "$(grep '^releases after' "$o-3/summary.txt")" "releases after the baseline: 0"
is "report without a commit" "$(grep '^reviewed commit' "$o-3/summary.txt")" "reviewed commit: unknown, so every unit counts as changed"
is "every unit changed without a commit" "$(paste -sd, "$o-3/units-changed.txt")" "alpha,hook-guard"

"$here/facts.sh" "$o-4" 0.1.0 >/dev/null
is "baseline from the argument" "$(grep '^baseline' "$o-4/summary.txt")" "baseline: 0.1.0 (argument)"

"$here/facts.sh" "$o-5" 0.3.0 >/dev/null 2>&1 && code=0 || code=$?
is "unknown baseline fails" "$code" 2

# The report names the commit of the units.  A changed test is no change of a unit.
echo "The units are at commit $(git -C "$r" rev-parse HEAD)." >"$r/dot_pi/agent/docs/extension-reviews/0.2.0-2.md"
echo '// edit' >>"$a/test/check.ts"
"$here/facts.sh" "$o-6" >/dev/null
is "reviewed commit" "$(grep '^reviewed commit' "$o-6/summary.txt")" "reviewed commit: $(git -C "$r" rev-parse HEAD)"
is "no unit changed" "$(wc -c <"$o-6/units-changed.txt" | tr -d ' ')" 0

# An edited import of the adapter and a new file of the extension.
echo '// edit' >>"$r/dot_claude/hooks/guard/core.ts"
"$here/facts.sh" "$o-7" >/dev/null
is "changed import of the adapter" "$(paste -sd, "$o-7/units-changed.txt")" "hook-guard"
echo 'export {};' >"$a/extra.ts"
"$here/facts.sh" "$o-8" >/dev/null
is "new file of the extension" "$(paste -sd, "$o-8/units-changed.txt")" "alpha,hook-guard"
is "changed column" "$(grep '^alpha	' "$o-8/summary.txt" | cut -f 5)" yes

exit $fail
