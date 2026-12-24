/**
 * The file and process functions of ./core.ts under Node, for command.ts and
 * pi.ts. The mod defines the same functions over `$` in hooks/register.ts.
 */

import { spawn } from "node:child_process";
import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import type { Io, Settings } from "./core.ts";

/** As `$.process.run` in the mod, so that a program that hangs does not hang pi. */
const TIMEOUT_MS = 30_000;

/** `timeoutMs` is a parameter for the self-check only. */
export function nodeIo(timeoutMs = TIMEOUT_MS): Io {
  return {
    isFile: (path) =>
      stat(path).then(
        (found) => found.isFile(),
        () => false,
      ),
    realpath: (path) => realpath(path).catch(() => undefined),
    read: (path) => readFile(path, "utf8").catch(() => undefined),
    write: (path, text) => writeFile(path, text),
    run: (argv, cwd) =>
      new Promise((resolve) => {
        const [program = "", ...args] = argv;
        const child = spawn(program, args, {
          cwd,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        // A program that runs too long counts as missing. A child of it, such as
        // the Vale of check.sh, can hold the pipes open, so do not wait for them.
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          child.stdout.destroy();
          child.stderr.destroy();
          resolve(undefined);
        }, timeoutMs);
        child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
        child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
        // A program that cannot start (not installed) counts as missing.
        child.on("error", () => {
          clearTimeout(timer);
          resolve(undefined);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({ exitCode: code ?? 1, stdout, stderr });
        });
      }),
  };
}

export function nodeSettings(): Settings {
  const env = process.env;
  return {
    disable: env.CLAUDE_LINT_DISABLE,
    tmpdir: env.TMPDIR,
    valeDir: env.LINT_PROSE_VALE_DIR || `${env.HOME}/.config/vale`,
    hooksOff: env.AGENT_HOOKS_DISABLE,
  };
}
