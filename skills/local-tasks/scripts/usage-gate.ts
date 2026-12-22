// Usage gate for continuous task runs: prints a JSON decision based on the snapshot written by
// statusline.ts.
// Usage: node <skill>/scripts/usage-gate.ts [--threshold 80] [--wait]
// --wait sleeps until the 5-hour window resets and checks again (run it in the background).
// Exit code: 0 proceed, 3 wait (without --wait), 4 unknown (no fresh snapshot; callers proceed).
import { setTimeout as sleep } from "node:timers/promises";
import { readTextIfExists } from "./lib/files.ts";
import { evaluateUsage, usageSnapshotPath, type UsageSnapshot } from "./lib/usage.ts";

const args = process.argv.slice(2);
const t = args.indexOf("--threshold");
const threshold = t >= 0 ? Number(args[t + 1]) : undefined;
if (threshold !== undefined && !(threshold > 0 && threshold <= 100)) {
  console.error("--threshold must be a number in (0, 100]");
  process.exit(64);
}
const wait = args.includes("--wait");

async function readSnapshot(): Promise<UsageSnapshot | null> {
  const text = await readTextIfExists(usageSnapshotPath());
  if (text === null) return null;
  try {
    return JSON.parse(text) as UsageSnapshot;
  } catch {
    return null;
  }
}

for (;;) {
  const decision = evaluateUsage(await readSnapshot(), new Date(), threshold);
  console.log(JSON.stringify(decision));
  if (decision.action === "proceed") process.exit(0);
  if (decision.action === "unknown") process.exit(4);
  if (!wait) process.exit(3);
  // One minute past the reset, so the next status line refresh can report the new window.
  await sleep(Math.max(Date.parse(decision.until) - Date.now(), 0) + 60_000);
}
