/**
 * Run all supported tracked and untracked files: node repository.ts [--changed] [directory].
 * With --changed, run only the changed and untracked files that the stop hook takes.
 */
import { check } from "./core.ts";
import { nodeIo, nodeSettings } from "./io.ts";

const args = process.argv.slice(2);
const changed = args[0] === "--changed";
if (changed) args.shift();
if (args.length > 1) {
  process.stderr.write("Usage: node repository.ts [--changed] [directory]\n");
  process.exitCode = 2;
} else {
  const cwd = args[0] || process.cwd();
  try {
    const result = await check(cwd, nodeIo(cwd), {
      ...nodeSettings(),
      all: !changed,
      // The full check puts the coverage notices in its result. The stop hook selection does not.
      notice: changed ? (message) => process.stderr.write(`${message}\n`) : undefined,
    });
    if (result) {
      process.stderr.write(result);
      process.exitCode = 1;
    } else process.stdout.write(`${changed ? "Changed-file" : "Repository"} code checks passed.\n`);
  } catch (error) {
    process.stderr.write(`Repository code check failed: ${String(error)}\n`);
    process.exitCode = 1;
  }
}
