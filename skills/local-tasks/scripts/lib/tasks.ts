// Task front matter parsing, id handling and next-task selection for the local-tasks skill.
// Layout: docs/tasks/<ID>/task.md for open tasks, docs/tasks/archive/<ID>/task.md for finished
// (done) and dropped (out-of-scope) ones. Id format: Z<n>-<ABBREV>, e.g. Z12-PAYOUT-ACCT.

import { existsSync, readdirSync } from "node:fs";
import { readTextIfExists } from "./files.ts";
import { parseFrontMatter } from "./front-matter.ts";

export const STATUSES = [
  "fog",
  "new",
  "reviewed",
  "specified",
  "in_progress",
  "done",
  "out-of-scope",
] as const;
export type Status = (typeof STATUSES)[number];

export const KINDS = ["work", "decision", "map"] as const;
export type Kind = (typeof KINDS)[number];

export const COMMIT_TYPES = ["feat", "fix", "chore", "docs", "refactor", "test", "perf", "ci"];

export const ID_RE = /^Z([1-9]\d*)-([A-Z0-9]+(?:-[A-Z0-9]+)*)$/;

export type TaskMeta = {
  id: string;
  title: string;
  kind: Kind;
  /** Conventional Commits type; required for `work` once it leaves fog, optional before. */
  type: string;
  status: Status;
  parent?: string;
  dependsOn: string[];
  /** Fog only: what makes the item worth specifying. Task ids ("Z5-ORG-MODEL done") or free text. */
  trigger?: string;
  /** Out-of-scope only: why the item was dropped. */
  reason?: string;
  model: string;
  blocked?: string;
};

export type NextStep = "review" | "discuss" | "impl" | "resume" | "grill";
export type Candidate = TaskMeta & { next: NextStep };

export type Selection = {
  candidates: Candidate[];
  blocked: { id: string; reason: string }[];
};

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseId(id: string): { n: number; abbrev: string } | null {
  const m = id.match(ID_RE);
  return m ? { n: Number(m[1]), abbrev: m[2]! } : null;
}

/** Natural order: creation number first (Z2 before Z10), then the abbreviation. */
export function compareIds(a: string, b: string): number {
  const pa = parseId(a);
  const pb = parseId(b);
  if (pa && pb) return pa.n - pb.n || pa.abbrev.localeCompare(pb.abbrev);
  return a.localeCompare(b);
}

/** Branch of a task: `<type>/<id lowercased>`, e.g. `feat/z12-payout-acct`. */
export function branchName(type: string, id: string): string {
  return `${type}/${id.toLowerCase()}`;
}

/** Finds the branch of a task among local and `origin/` branch names. */
export function findTaskBranch(branches: string[], id: string): string | null {
  const re = new RegExp(`^(?:origin/)?([a-z]+/${id.toLowerCase()})$`);
  for (const b of branches) {
    const m = b.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

/** Parses the YAML front matter (free-text values such as `title` are double-quoted). */
export function parseTask(text: string): TaskMeta {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match?.[1]) throw new Error("missing front matter");
  let f: Record<string, unknown>;
  try {
    f = parseFrontMatter(match[1], 2);
  } catch (e) {
    throw new Error(
      `front matter is not valid YAML (quote free-text values): ${(e as Error).message}`,
    );
  }
  const id = str(f.id);
  if (!ID_RE.test(id)) throw new Error(`invalid id "${id}" (expected Z<n>-<ABBREV>)`);
  const status = str(f.status) as Status;
  if (!STATUSES.includes(status)) throw new Error(`${id}: invalid status "${status}"`);
  const kind = (str(f.kind) || "work") as Kind;
  if (!KINDS.includes(kind)) throw new Error(`${id}: invalid kind "${kind}"`);
  const deps = f.depends_on ?? [];
  if (!Array.isArray(deps)) throw new Error(`${id}: depends_on must be a [list]`);
  const dependsOn = deps.map(String);
  for (const d of dependsOn) if (!ID_RE.test(d)) throw new Error(`${id}: invalid dependency "${d}"`);
  const parent = str(f.parent);
  if (parent && !ID_RE.test(parent)) throw new Error(`${id}: invalid parent "${parent}"`);
  const type = str(f.type);
  if (kind === "work" && status !== "fog" && !COMMIT_TYPES.includes(type))
    throw new Error(`${id}: work task needs a Conventional Commits type, got "${type}"`);
  if (type && !COMMIT_TYPES.includes(type))
    throw new Error(`${id}: invalid type "${type}"`);
  if (status === "fog" && !str(f.trigger)) throw new Error(`${id}: fog task needs a trigger`);
  if (status === "out-of-scope" && !str(f.reason))
    throw new Error(`${id}: out-of-scope task needs a reason`);

  const task: TaskMeta = {
    id,
    title: str(f.title),
    kind,
    type,
    status,
    dependsOn,
    model: str(f.model),
  };
  if (parent) task.parent = parent;
  if (str(f.trigger)) task.trigger = str(f.trigger);
  if (str(f.reason)) task.reason = str(f.reason);
  if (str(f.blocked)) task.blocked = str(f.blocked);
  return task;
}

/** The step that moves a task forward. Decisions are grilled (interactive), never implemented. */
export function nextStep(task: TaskMeta): NextStep {
  if (task.kind === "decision") return "grill";
  switch (task.status) {
    case "new":
      return "review";
    case "reviewed":
      return "discuss";
    case "specified":
      return "impl";
    case "in_progress":
      return "resume";
    default:
      throw new Error(`${task.id}: no next step for status "${task.status}"`);
  }
}

/** Why a task cannot start yet, or null when all its dependencies are done. */
export function dependencyProblem(task: TaskMeta, byId: Map<string, TaskMeta>): string | null {
  const unmet: string[] = [];
  for (const d of task.dependsOn) {
    const dep = byId.get(d);
    if (!dep) return `unknown dependency ${d}`;
    if (dep.status === "out-of-scope") return `depends on dropped task ${d}`;
    if (dep.status !== "done") unmet.push(d);
  }
  return unmet.length > 0 ? `depends on ${unmet.join(", ")}` : null;
}

/** `ready` is derived, never stored: specified work whose dependencies are all done. */
export function isReady(task: TaskMeta, byId: Map<string, TaskMeta>): boolean {
  return (
    task.kind === "work" &&
    task.status === "specified" &&
    !task.blocked &&
    dependencyProblem(task, byId) === null
  );
}

/**
 * Picks the tasks that can be worked on now. `withBranch` are the ids that already have a task
 * branch: /local-tasks impl sets `in_progress` on the task branch, so on the default branch a
 * started task still shows as `specified`. Started tasks come first, then natural id order.
 * Maps are containers, fog is not specified yet, finished and dropped tasks are history.
 */
export function selectTasks(
  tasks: TaskMeta[],
  skip: string[] = [],
  withBranch: string[] = [],
): Selection {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const candidates: Candidate[] = [];
  const blocked: Selection["blocked"] = [];
  for (const task of tasks) {
    if (task.kind === "map" || skip.includes(task.id)) continue;
    if (["fog", "done", "out-of-scope"].includes(task.status)) continue;
    if (task.blocked) {
      blocked.push({ id: task.id, reason: `blocked: ${task.blocked}` });
      continue;
    }
    const problem = dependencyProblem(task, byId);
    if (problem) {
      blocked.push({ id: task.id, reason: problem });
      continue;
    }
    const started = task.status === "in_progress" || withBranch.includes(task.id);
    candidates.push({ ...task, next: started && task.kind === "work" ? "resume" : nextStep(task) });
  }
  candidates.sort(
    (a, b) =>
      Number(b.next === "resume") - Number(a.next === "resume") || compareIds(a.id, b.id),
  );
  blocked.sort((a, b) => compareIds(a.id, b.id));
  return { candidates, blocked };
}

/** Keeps only task `id` (`--only`, used by task-loop so the session works on the task it picked). */
export function restrictTo(selection: Selection, id: string): Selection & { reason?: string } {
  const candidates = selection.candidates.filter((c) => c.id === id);
  if (candidates.length > 0) return { ...selection, candidates };
  const blocked = selection.blocked.find((b) => b.id === id);
  return {
    ...selection,
    candidates,
    reason: blocked ? `${id} is blocked: ${blocked.reason}` : `${id} is not an open task`,
  };
}

export type TriggerCheck =
  | { kind: "tasks"; ids: string[] }
  | { kind: "judgment"; text: string };

/**
 * A trigger that only names tasks ("Z5-ORG-MODEL done", "Z5-ORG-MODEL, Z7-OWNER-PAY") is machine
 * checkable; anything else is free text that an agent judges during `/local-tasks fog`.
 */
export function parseTrigger(trigger: string): TriggerCheck {
  const ids = trigger
    .split(/[,\s]+/)
    .filter((w) => w && w.toLowerCase() !== "done" && w.toLowerCase() !== "and");
  if (ids.length > 0 && ids.every((w) => ID_RE.test(w))) return { kind: "tasks", ids };
  return { kind: "judgment", text: trigger };
}

export type FogReport = {
  fired: { id: string; trigger: string }[];
  waiting: { id: string; trigger: string }[];
  judgment: { id: string; trigger: string }[];
};

export function reviewFog(tasks: TaskMeta[]): FogReport {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const report: FogReport = { fired: [], waiting: [], judgment: [] };
  for (const t of tasks) {
    if (t.status !== "fog" || !t.trigger) continue;
    const check = parseTrigger(t.trigger);
    const item = { id: t.id, trigger: t.trigger };
    if (check.kind === "judgment") report.judgment.push(item);
    else if (check.ids.every((id) => byId.get(id)?.status === "done")) report.fired.push(item);
    else report.waiting.push(item);
  }
  for (const list of Object.values(report)) list.sort((a, b) => compareIds(a.id, b.id));
  return report;
}

export type LoadResult = { tasks: TaskMeta[]; errors: string[] };

/** Names of the task folders in `dir` that hold a task.md; none when `dir` does not exist. */
function taskFolders(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f !== "archive" && !f.startsWith(".") && existsSync(`${dir}/${f}/task.md`))
    .sort();
}

/** Reads every task.md under `root` (open) and `root/archive` (finished or dropped). */
export async function loadTasks(root = "docs/tasks"): Promise<LoadResult> {
  const tasks: TaskMeta[] = [];
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const dir of [root, `${root}/archive`]) {
    for (const folder of taskFolders(dir)) {
      const path = `${dir}/${folder}/task.md`;
      try {
        const task = parseTask((await readTextIfExists(path)) ?? "");
        if (task.id !== folder) throw new Error(`id ${task.id} does not match folder "${folder}"`);
        const archived = path.includes("/archive/");
        if (archived && !["done", "out-of-scope"].includes(task.status))
          throw new Error(`archived task has status "${task.status}"`);
        if (!archived && ["done", "out-of-scope"].includes(task.status))
          throw new Error(`${task.status} task is not archived yet`);
        const earlier = seen.get(task.id);
        if (earlier) throw new Error(`duplicate id, also in ${earlier}`);
        seen.set(task.id, path);
        tasks.push(task);
      } catch (e) {
        errors.push(`${path}: ${(e as Error).message}`);
      }
    }
  }
  tasks.sort((a, b) => compareIds(a.id, b.id));
  return { tasks, errors };
}
