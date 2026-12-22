// Runs external commands (git, gh) under Node or Bun. No shell is involved.
import { execFile, spawn } from "node:child_process";

export type RunResult = { exitCode: number; stdout: string; stderr: string };

const MAX_BUFFER = 64 * 1024 * 1024;
/** Exit code a shell uses for a command that does not exist. */
const NOT_FOUND = 127;

/** Never rejects for a failing or missing command: the exit code says what happened. */
export function run(cmd: string, args: string[]): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(cmd, args, { maxBuffer: MAX_BUFFER }, (error, stdout, stderr) => {
      const code = error?.code;
      const exitCode = !error ? 0 : code === "ENOENT" ? NOT_FOUND : typeof code === "number" ? code : 1;
      resolve({ exitCode, stdout: String(stdout), stderr: String(stderr) || (error?.message ?? "") });
    });
  });
}

/** Stdout of a command that must succeed. */
export async function capture(cmd: string, args: string[]): Promise<string> {
  const r = await run(cmd, args);
  if (r.exitCode !== 0)
    throw new Error(`${cmd} ${args.join(" ")} failed (${r.exitCode}): ${r.stderr.trim()}`);
  return r.stdout;
}

/** Runs a command with its output shown, and returns the exit code. */
export function runInherit(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit" });
    child.on("error", () => resolve(NOT_FOUND));
    child.on("close", (code) => resolve(code ?? 1));
  });
}
