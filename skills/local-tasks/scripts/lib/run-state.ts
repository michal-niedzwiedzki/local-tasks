// State of one continuous run (task-loop.ts), kept outside git so it survives context
// compaction and restarts: tasks this run finished and tasks it gave up on.

import { readTextIfExists, writeTextFile } from "./files.ts";

export const RUN_STATE_PATH = ".claude/state/run.json";

export type RunState = {
  startedAt: string;
  done: string[];
  skip: string[];
};

export function emptyRunState(now: Date): RunState {
  return { startedAt: now.toISOString(), done: [], skip: [] };
}

/** Parses the state file; anything unreadable counts as no run in progress. */
export function parseRunState(text: string | null, now: Date): RunState {
  if (!text) return emptyRunState(now);
  try {
    const raw = JSON.parse(text) as Partial<RunState>;
    const ids = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    return {
      startedAt: typeof raw.startedAt === "string" ? raw.startedAt : now.toISOString(),
      done: ids(raw.done),
      skip: ids(raw.skip),
    };
  } catch {
    return emptyRunState(now);
  }
}

export async function readRunState(path = RUN_STATE_PATH): Promise<RunState> {
  return parseRunState(await readTextIfExists(path), new Date());
}

export async function writeRunState(state: RunState, path = RUN_STATE_PATH): Promise<void> {
  await writeTextFile(path, `${JSON.stringify(state, null, 2)}\n`);
}
