// Decides whether the working copy is in a state where a /local-tasks step may start.
// The I/O lives in scripts/task-preflight.ts; this module only judges the collected state.
// Repo-specific checks (databases, hooks) are deliberately absent: put them in your own wrapper.

export type RepoState = {
  /** `git fetch origin` succeeded, so the origin refs below are current. */
  fetchOk: boolean;
  hasOrigin: boolean;
  ghAuthenticated: boolean;
  defaultBranch: string;
  currentBranch: string;
  dirtyFiles: string[];
  /** Commits of the local default branch not on origin, and the reverse. */
  defaultAhead: number;
  defaultBehind: number;
  /** Same for the current branch and its origin counterpart; null when it has none. */
  branchAhead: number | null;
  branchBehind: number | null;
};

export type Problem = {
  code: string;
  /** `fix`: the agent repairs it (the hint says how) and reruns preflight; `stop`: end the run. */
  severity: "fix" | "stop";
  message: string;
  hint: string;
};

export type Report = { ok: boolean; expectedBranch: string; problems: Problem[] };

/** Files a step of task `id` may leave behind: anything inside its own folder, open or archived. */
export function isTaskFile(path: string, id: string): boolean {
  return (
    path.startsWith(`docs/tasks/${id}/`) ||
    path.startsWith(`docs/tasks/archive/${id}/`) ||
    // a move to the archive shows up as a deletion plus an addition
    path === `docs/tasks/${id}`
  );
}

export function assessPreflight(
  s: RepoState,
  opts: { expectedBranch: string; taskId?: string },
): Report {
  const problems: Problem[] = [];
  const stop = (code: string, message: string, hint: string) =>
    problems.push({ code, severity: "stop", message, hint });
  const fix = (code: string, message: string, hint: string) =>
    problems.push({ code, severity: "fix", message, hint });
  const def = s.defaultBranch;

  if (!s.hasOrigin) stop("no-remote", "repository has no origin remote", "add the remote");
  if (!s.fetchOk)
    stop(
      "fetch",
      "`git fetch origin` failed; origin state is unknown",
      "check the network and access to origin",
    );
  if (!s.ghAuthenticated) stop("gh-auth", "gh is not authenticated", "run `gh auth login`");

  // The loop's own run state and logs are not work in progress.
  const dirty = s.dirtyFiles.filter((f) => !f.startsWith(".claude/state/"));
  if (dirty.length > 0) {
    const own = opts.taskId ? dirty.filter((f) => isTaskFile(f, opts.taskId!)) : [];
    const foreign = dirty.filter((f) => !own.includes(f));
    if (foreign.length > 0)
      stop(
        "dirty",
        `uncommitted changes outside the task: ${foreign.join(", ")}`,
        "commit or stash them by hand; never discard them",
      );
    else
      fix(
        "dirty-task-files",
        `uncommitted files of ${opts.taskId}: ${own.join(", ")}`,
        `commit them on the current branch (\`docs(${opts.taskId?.toLowerCase()}): ...\`) and push`,
      );
  }

  if (s.defaultAhead > 0 && s.defaultBehind > 0)
    stop(
      "default-diverged",
      `local ${def} diverged from origin/${def} (${s.defaultAhead} ahead, ${s.defaultBehind} behind)`,
      "reconcile by hand",
    );
  else if (s.defaultAhead > 0)
    fix(
      "default-ahead",
      `local ${def} has ${s.defaultAhead} unpushed commit(s)`,
      `\`git push origin ${def}\``,
    );
  else if (s.defaultBehind > 0)
    fix(
      "default-behind",
      `local ${def} is ${s.defaultBehind} commit(s) behind origin/${def}`,
      `\`git switch ${def} && git pull --ff-only\` (then the install command from CONFIG.md, if any), then switch back`,
    );

  if (s.currentBranch !== opts.expectedBranch)
    fix(
      "wrong-branch",
      `on branch "${s.currentBranch}", expected "${opts.expectedBranch}"`,
      `\`git switch ${opts.expectedBranch}\` (create it from the up-to-date ${def} if it does not exist)`,
    );
  else if (s.currentBranch !== def && s.branchAhead !== null && s.branchBehind !== null) {
    if (s.branchAhead > 0 && s.branchBehind > 0)
      stop(
        "branch-diverged",
        `branch diverged from its origin counterpart (${s.branchAhead} ahead, ${s.branchBehind} behind)`,
        "reconcile by hand; never force-push",
      );
    else if (s.branchBehind > 0)
      fix(
        "branch-behind",
        `branch is ${s.branchBehind} commit(s) behind origin`,
        "`git pull --ff-only`",
      );
  }

  return { ok: problems.length === 0, expectedBranch: opts.expectedBranch, problems };
}
