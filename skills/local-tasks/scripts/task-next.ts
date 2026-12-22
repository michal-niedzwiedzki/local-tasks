// Prints, as JSON, the tasks that can be worked on now, plus the fog review (see lib/tasks.ts).
// Usage: node <skill>/scripts/task-next.ts [--skip Z2-A,Z4-B] [--only Z4-B]
// Run it on an up-to-date default branch. Skip ids also come from .claude/state/run.json.
import { run } from "./lib/proc.ts";
import { findTaskBranch, loadTasks, restrictTo, reviewFog, selectTasks } from "./lib/tasks.ts";
import { readRunState } from "./lib/run-state.ts";

const args = process.argv.slice(2);
const skipArg = args.indexOf("--skip");
const skip = new Set(skipArg >= 0 ? (args[skipArg + 1] ?? "").split(",").filter(Boolean) : []);
for (const id of (await readRunState()).skip) skip.add(id);

const { tasks, errors } = await loadTasks();
const branches = (await run("git", ["branch", "--all", "--format=%(refname:short)"])).stdout
  .split("\n")
  .filter(Boolean);
const withBranch = tasks.map((t) => t.id).filter((id) => findTaskBranch(branches, id) !== null);

const onlyArg = args.indexOf("--only");
const only = onlyArg >= 0 ? args[onlyArg + 1]?.toUpperCase() : undefined;
const all = selectTasks(tasks, [...skip], withBranch);
const selection = only ? restrictTo(all, only) : all;
console.log(
  JSON.stringify({ ...selection, skip: [...skip], fog: reviewFog(tasks), errors }, null, 2),
);
process.exitCode = errors.length > 0 ? 1 : 0;
