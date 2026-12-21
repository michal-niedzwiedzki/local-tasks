// Checks git and GitHub before a /local-tasks step; prints a JSON report.
// Usage: bun <skill>/scripts/task-preflight.ts [--task <ID>] [--step plan|impl] [--branch <expected>]
// Planning steps (default) work on the default branch. With --step impl the expected branch is the
// task's branch when it exists, otherwise the default branch (from which impl creates it).
// Exit code: 0 ok, 1 something to fix (see `problems[].hint`), 2 stop the run.
import { $ } from "bun";
import { loadConfig } from "./lib/config.ts";
import { resolveDefaultBranch } from "./lib/git.ts";
import { assessPreflight, isTaskFile, type RepoState } from "./lib/preflight.ts";
import { findTaskBranch } from "./lib/tasks.ts";

const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const taskId = arg("--task")?.toUpperCase();

const ok = async (p: ReturnType<typeof $>) => (await p.nothrow().quiet()).exitCode === 0;
const out = async (p: ReturnType<typeof $>) => (await p.nothrow().quiet()).stdout.toString().trim();

async function aheadBehind(left: string, right: string): Promise<[number, number] | null> {
  if (!(await ok($`git rev-parse --verify --quiet ${right}`))) return null;
  const [a, b] = (await out($`git rev-list --left-right --count ${left}...${right}`)).split(/\s+/);
  return [Number(a), Number(b)];
}

const fetchOk = await ok($`git fetch --quiet --prune origin`);
const config = await loadConfig();
const defaultBranch = await resolveDefaultBranch(config);

const branches = (await out($`git branch --all --format=${"%(refname:short)"}`)).split("\n");
let expectedBranch = arg("--branch") ?? defaultBranch;
if (taskId && arg("--step") === "impl" && !arg("--branch")) {
  expectedBranch = findTaskBranch(branches, taskId) ?? defaultBranch;
}

const currentBranch = await out($`git rev-parse --abbrev-ref HEAD`);
const def = await aheadBehind(defaultBranch, `origin/${defaultBranch}`);
const branch =
  currentBranch === defaultBranch ? null : await aheadBehind("HEAD", `origin/${currentBranch}`);
// Untracked files that are not the task's own never get in the way of a planning commit (it adds
// only the task folder) or of switching branches, so only tracked changes and the task's own
// untracked files count as dirty.
const dirtyFiles = (await $`git status --porcelain -uall`.nothrow().quiet()).stdout
  .toString()
  .split("\n")
  .filter(Boolean)
  .map((l) => ({
    untracked: l.startsWith("??"),
    path: l
      .slice(3)
      .replace(/^.* -> /, "")
      .replace(/^"|"$/g, ""),
  }))
  .filter((f) => !f.untracked || (taskId !== undefined && isTaskFile(f.path, taskId)))
  .map((f) => f.path);

const state: RepoState = {
  fetchOk,
  hasOrigin: await ok($`git remote get-url origin`),
  ghAuthenticated: await ok($`gh auth status`),
  defaultBranch,
  currentBranch,
  dirtyFiles,
  defaultAhead: def?.[0] ?? 0,
  defaultBehind: def?.[1] ?? 0,
  branchAhead: branch?.[0] ?? null,
  branchBehind: branch?.[1] ?? null,
};

const report = assessPreflight(state, { expectedBranch, taskId });
console.log(JSON.stringify({ ...report, state }, null, 2));
process.exit(report.ok ? 0 : report.problems.some((p) => p.severity === "stop") ? 2 : 1);
