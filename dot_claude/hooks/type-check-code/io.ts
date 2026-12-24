/**
 * The file and process functions of ./core.ts under Node, for command.ts,
 * pi.ts, and omp.ts.
 */

import { spawn } from "node:child_process";
import { access, constants, stat } from "node:fs/promises";
import type { Io, Settings } from "./core.ts";

/**
 * How long the programs of one check may run together, from the call of `nodeIo`: a type checker can
 * take long, and projects can wait for each other. Below the 60 s timeout of the Claude Code and
 * Codex Stop entry, so a slow checker does not take the result of the other with it.
 */
const TIMEOUT_MS = 50_000;

/** `timeoutMs` is a parameter for the self-check only. */
export function nodeIo(timeoutMs = TIMEOUT_MS): Io {
  const deadline = Date.now() + timeoutMs;
  const isFile = (path: string) =>
    stat(path).then(
      (found) => found.isFile(),
      () => false,
    );
  return {
    isFile,
    isProgram: (path) =>
      access(path, constants.X_OK).then(
        () => isFile(path),
        () => false,
      ),
    run: (argv, cwd) =>
      new Promise((resolve) => {
        const left = deadline - Date.now();
        if (left <= 0) return resolve({ exitCode: 1, stdout: "", stderr: "", timedOut: true });
        const [program = "", ...args] = argv;
        const child = spawn(program, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        // Decode as a stream, so that a character split across two chunks
        // stays whole.
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (chunk: string) => (stdout += chunk));
        child.stderr.on("data", (chunk: string) => (stderr += chunk));
        // A program that the timeout stops is a failed run with `timedOut`: its output is cut off. Do
        // not wait for "close": a child of a wrapper script can hold the pipes open after the wrapper
        // ends, and then the hook would run into the 60 s timeout of its entry.
        // shortcut: SIGTERM reaches only the program itself, so such a child runs on until its
        // work is done. The upgrade is a process group, which must then also end with the hook.
        const timer = setTimeout(() => {
          child.kill();
          child.stdout.destroy();
          child.stderr.destroy();
          child.unref();
          resolve({ exitCode: 1, stdout, stderr, timedOut: true });
        }, left);
        // A program that cannot start (not installed) counts as missing.
        child.on("error", () => {
          clearTimeout(timer);
          resolve(undefined);
        });
        child.on("close", (code, signal) => {
          clearTimeout(timer);
          resolve(
            signal
              ? { exitCode: 1, stdout, stderr, timedOut: true }
              : { exitCode: code ?? 1, stdout, stderr },
          );
        });
      }),
  };
}

export function nodeSettings(): Settings {
  return { hooksOff: process.env.AGENT_HOOKS_DISABLE };
}
