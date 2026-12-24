/**
 * The file and process functions of ./core.ts under Node, for command.ts and
 * pi.ts. The mod defines the same functions over `$` in hooks/register.ts.
 */

import { spawn } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import type { Io, Settings } from "./core.ts";

/** Whether a run of nodeIo passed its limit: its file can be written in part. */
export let stopped = false;

export const nodeIo: Io = {
  stat: (path) =>
    stat(path).then(
      (found) => ({
        kind: found.isFile() ? "file" : found.isDirectory() ? "dir" : "other",
        mtimeMs: found.mtimeMs,
      }),
      () => undefined,
    ),
  read: (path) => readFile(path, "utf8").catch(() => undefined),
  run: (argv, { cwd, env, timeoutMs = 30_000 }) =>
    new Promise<{ exitCode: number; stdout: string } | undefined>((resolve) => {
      const [program = "", ...args] = argv;
      const child = spawn(program, args, {
        cwd,
        env: { ...process.env, ...env },
        stdio: ["ignore", "pipe", "ignore"],
      });
      // The destroy ends the run also when a child of the program holds stdout.
      const timer = setTimeout(() => {
        stopped = true;
        child.kill("SIGKILL");
        child.stdout.destroy();
      }, timeoutMs);
      let stdout = "";
      // setEncoding keeps a character whole that is split across two chunks.
      child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
      // A program that cannot start (not installed, or a cwd that does not
      // exist) counts as missing.
      child.on("error", () => {
        clearTimeout(timer);
        resolve(undefined);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ exitCode: code ?? 1, stdout });
      });
      // spawn throws for a cwd that is a file, and for arguments that are too long.
    }).catch(() => undefined),
};

export function nodeSettings(): Settings {
  return {
    tmpdir: process.env.TMPDIR,
    hooksOff: process.env.AGENT_HOOKS_DISABLE,
  };
}
