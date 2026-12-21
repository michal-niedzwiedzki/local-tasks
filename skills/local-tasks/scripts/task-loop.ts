// Continuous, non-interactive task runs: one fresh `claude -p "/local-tasks next --solo --only <id>"`
// session per task, so context never piles up across tasks. Between sessions it checks the plan
// usage, the repository state and whether the task reached docs/tasks/archive on origin's default
// branch. Grilling (decision) tasks need a human and are never started here.
// Usage (from the repo root): bun <skill>/scripts/task-loop.ts [--max-tasks 5] [--resume]
//                                 [--dry-run] [--model opus] [--permission-mode auto]
// State: .claude/state/run.json (done and skipped ids); logs: .claude/state/logs/.
import { $ } from "bun";
import { loadConfig } from "./lib/config.ts";
import { resolveDefaultBranch } from "./lib/git.ts";
import { isRateLimited, isUnattendable, parseLoopArgs, repairCommands, sessionOutcome } from "./lib/loop.ts";
import { emptyRunState, readRunState, writeRunState } from "./lib/run-state.ts";
import type { Selection } from "./lib/tasks.ts";
import { evaluateUsage, usageSnapshotPath, type UsageSnapshot } from "./lib/usage.ts";

const MAX_RETRIES = 3;
const RATE_LIMIT_BACKOFF_MS = 30 * 60_000;
const here = import.meta.dir;

const opts = parseLoopArgs(process.argv.slice(2));
const config = await loadConfig();
const defaultBranch = await resolveDefaultBranch(config);
const state = opts.resume ? await readRunState() : emptyRunState(new Date());
await writeRunState(state);
const retries = new Map<string, number>();
const log = (msg: string) => console.log(`[task-loop ${new Date().toISOString()}] ${msg}`);

async function snapshot(): Promise<UsageSnapshot | null> {
  const file = Bun.file(usageSnapshotPath());
  return (await file.exists())
    ? ((await file.json().catch(() => null)) as UsageSnapshot | null)
    : null;
}

async function waitForUsage(): Promise<void> {
  for (;;) {
    const d = evaluateUsage(await snapshot(), new Date());
    if (d.action !== "wait") {
      log(`usage: ${d.action} (${d.reason})`);
      return;
    }
    log(`usage: ${d.reason}; waiting until ${d.until}`);
    await Bun.sleep(Math.max(Date.parse(d.until) - Date.now(), 0) + 60_000);
  }
}

async function archivedOnDefault(id: string): Promise<boolean> {
  await $`git fetch --quiet origin`.nothrow().quiet();
  const entries = await $`git ls-tree --name-only origin/${defaultBranch} docs/tasks/archive/`
    .nothrow()
    .quiet()
    .text();
  return entries.split("\n").includes(`docs/tasks/archive/${id}`);
}

async function runSession(id: string): Promise<{ output: string; exitCode: number }> {
  const prompt = `/local-tasks next --solo --only ${id}`;
  const args = ["claude", "-p", prompt, "--permission-mode", opts.permissionMode];
  if (opts.model) args.push("--model", opts.model);
  const logPath = `.claude/state/logs/${new Date().toISOString().replace(/[:.]/g, "-")}-${id}.log`;
  log(`starting session for ${id} (log: ${logPath})`);
  const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  const writer = Bun.file(logPath).writer();
  let output = "";
  const pump = async (stream: ReadableStream<Uint8Array>, sink: NodeJS.WriteStream) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      const text = decoder.decode(chunk, { stream: true });
      output += text;
      sink.write(text);
      writer.write(text);
    }
  };
  await Promise.all([
    pump(proc.stdout, process.stdout),
    pump(proc.stderr, process.stderr),
    proc.exited,
  ]);
  await writer.end();
  log(`session for ${id} exited with ${proc.exitCode}`);
  return { output, exitCode: proc.exitCode ?? 1 };
}

/** Selection must read a clean, up-to-date default branch: repair what is safe, stop on the rest. */
async function preflightOk(): Promise<boolean> {
  for (let round = 0; round <= 2; round++) {
    const run = await $`bun ${here}/task-preflight.ts`.nothrow().quiet();
    if (run.exitCode === 0) return true;
    if (round === 2) break;
    const report = JSON.parse(run.stdout.toString()) as {
      problems: { code: string; severity: string }[];
    };
    const commands = repairCommands(report.problems, {
      defaultBranch,
      installCmd: config.installCmd,
    });
    if (!commands) {
      log(`preflight needs the agent or a human; stopping:\n${run.stdout}`);
      return false;
    }
    for (const cmd of commands) {
      log(`repair: ${cmd.join(" ")}`);
      if ((await $`${cmd}`.nothrow()).exitCode !== 0) {
        log(`repair failed: ${cmd.join(" ")}`);
        return false;
      }
    }
  }
  log("preflight still failing after repairs; stopping");
  return false;
}

while (state.done.length + state.skip.length < opts.maxTasks) {
  await waitForUsage();

  if (!(await preflightOk())) break;

  const next = await $`bun ${here}/task-next.ts`.nothrow().quiet();
  const selection = JSON.parse(next.stdout.toString()) as Selection & { errors: string[] };
  if (selection.errors.length > 0) {
    log(`cannot read task files: ${selection.errors.join("; ")}`);
    break;
  }
  const task = selection.candidates.find(isUnattendable);
  if (!task) {
    const waiting = selection.candidates.map((c) => `${c.id} (needs you: ${c.next})`);
    const blocked = selection.blocked.map((b) => `${b.id} (${b.reason})`);
    const rest = [...waiting, ...blocked].join(", ");
    log(`nothing to do unattended${rest ? `; waiting: ${rest}` : ""}`);
    break;
  }
  if (opts.dryRun) {
    log(`dry run: would start ${task.id} (${task.status} -> ${task.next})`);
    break;
  }

  const { output, exitCode } = await runSession(task.id);
  const outcome = sessionOutcome({
    archivedOnDefault: await archivedOnDefault(task.id),
    rateLimited: isRateLimited(output, exitCode),
  });
  if (outcome === "done") {
    state.done.push(task.id);
    log(`${task.id} done`);
  } else if (outcome === "retry" && (retries.get(task.id) ?? 0) < MAX_RETRIES) {
    retries.set(task.id, (retries.get(task.id) ?? 0) + 1);
    const d = evaluateUsage(await snapshot(), new Date());
    const until =
      d.action === "wait" ? Date.parse(d.until) + 60_000 : Date.now() + RATE_LIMIT_BACKOFF_MS;
    log(`${task.id} hit the plan limit; retrying after ${new Date(until).toISOString()}`);
    await Bun.sleep(Math.max(until - Date.now(), 0));
  } else {
    state.skip.push(task.id);
    log(`${task.id} not finished; skipped for the rest of this run (see the session log)`);
  }
  await writeRunState(state);
}

log(`run finished: done [${state.done.join(", ")}], skipped [${state.skip.join(", ")}]`);
