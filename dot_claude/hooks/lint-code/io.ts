/** File and process functions for the stop-time adapters. */

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Io, Settings } from "./core.ts";

/** `timeoutMs` is a parameter for the self-check only. */
export function nodeIo(cwd: string, timeoutMs = 30_000): Io {
  return {
    stat: (path) =>
      stat(path).then(
        (found) => ({ isFile: found.isFile() }),
        () => undefined,
      ),
    read: (path) => readFile(path, "utf8"),
    run: (argv, options) =>
      new Promise((resolve) => {
        const [program = "", ...args] = argv;
        let child: ChildProcessWithoutNullStreams;
        try {
          child = spawn(program, args, {
            cwd: options?.cwd ?? cwd,
            env: { ...process.env, ...options?.env },
            stdio: ["pipe", "pipe", "pipe"],
          });
        } catch {
          // spawn throws for some errors, such as ELOOP, and sends an "error" event for others.
          resolve(undefined);
          return;
        }
        // A linter that exits before it reads everything must not crash the hook.
        child.stdin.on("error", () => {}).end(options?.stdin);
        let stdout = "";
        let stderr = "";
        // Do not wait for "close" after the limit: a child of a wrapper script can hold the pipes
        // open after the wrapper ends.
        // shortcut: SIGKILL reaches only the program itself, so such a child runs on until its work
        // is done. The upgrade is a process group, which must then also end with the hook.
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          child.stdin.destroy();
          child.stdout.destroy();
          child.stderr.destroy();
          child.unref();
          resolve({ exitCode: -1, output: `timed out after ${timeoutMs / 1000} seconds` });
        }, timeoutMs);
        child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
        child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
        child.on("error", () => {
          clearTimeout(timer);
          resolve(undefined);
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          resolve({
            exitCode: code ?? -1,
            output: stdout + stderr || (code === null ? "process terminated by signal" : ""),
          });
        });
      }),
  };
}

export function nodeSettings(): Settings {
  return {
    // import.meta.url is the real path, also when pi loads pi.ts by setting.
    configDir: fileURLToPath(new URL("./config", import.meta.url)),
    disable: process.env.CLAUDE_LINT_DISABLE,
    tmpdir: process.env.TMPDIR,
    hooksOff: process.env.AGENT_HOOKS_DISABLE,
  };
}
