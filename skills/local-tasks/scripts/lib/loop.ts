// Decisions of the continuous task loop (scripts/task-loop.ts) that do not need I/O.

export type LoopOptions = {
  maxTasks: number;
  resume: boolean;
  dryRun: boolean;
  model?: string;
  permissionMode: string;
};

export function parseLoopArgs(args: string[]): LoopOptions {
  const value = (name: string) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`${name} needs a value`);
    return v;
  };
  const max = value("--max-tasks");
  const maxTasks = max === undefined ? 5 : Number(max);
  if (!Number.isInteger(maxTasks) || maxTasks < 1)
    throw new Error("--max-tasks must be a positive integer");
  return {
    maxTasks,
    resume: args.includes("--resume"),
    dryRun: args.includes("--dry-run"),
    model: value("--model"),
    permissionMode: value("--permission-mode") ?? "auto",
  };
}

/**
 * A session cut off by the plan limit: Claude Code exits non-zero and its last lines carry the
 * limit notice. Only the notice itself is matched, so task content (e.g. an API rate limiter)
 * does not count.
 */
export function isRateLimited(output: string, exitCode: number): boolean {
  if (exitCode === 0) return false;
  return /claude (ai )?usage limit reached|5-hour limit reached|you've hit your (usage )?limit/i.test(
    output.slice(-2000),
  );
}

/**
 * Commands the loop may run itself to repair preflight problems before selecting a task (the
 * selection must read an up-to-date default branch). Null when some problem needs the agent or
 * a human.
 */
export function repairCommands(
  problems: { code: string; severity: string }[],
  repo: { defaultBranch: string; installCmd: string },
): string[][] | null {
  const install = repo.installCmd ? [repo.installCmd.split(/\s+/)] : [];
  const repairs: Record<string, string[][]> = {
    "wrong-branch": [["git", "switch", repo.defaultBranch]],
    "default-behind": [
      ["git", "switch", repo.defaultBranch],
      ["git", "pull", "--ff-only"],
      ...install,
    ],
  };
  const commands: string[][] = [];
  for (const p of problems) {
    const r = p.severity === "fix" ? repairs[p.code] : undefined;
    if (!r) return null;
    commands.push(...r);
  }
  return commands;
}

export type Outcome = "done" | "retry" | "skip";

/**
 * After one session: the task counts as done only when its folder reached docs/tasks/archive on
 * origin's default branch. A session cut off by the plan limit is retried; anything else is
 * skipped for the rest of the run (the session reported why).
 */
export function sessionOutcome(o: { archivedOnDefault: boolean; rateLimited: boolean }): Outcome {
  if (o.archivedOnDefault) return "done";
  return o.rateLimited ? "retry" : "skip";
}

/** Decisions need a human, so an unattended loop only starts work tasks. */
export function isUnattendable(candidate: { next: string }): boolean {
  return candidate.next !== "grill";
}
