// Claude Code status line: shows the model and plan usage, and stores the usage snapshot that
// usage-gate.ts reads (Claude Code gives `rate_limits` only to the status line).
import { formatUsage, snapshotFromStatusInput, usageSnapshotPath } from "./lib/usage.ts";

const input = JSON.parse((await Bun.stdin.text()) || "{}") as { model?: { display_name?: string } };
const snap = snapshotFromStatusInput(input, new Date());
if (snap) await Bun.write(usageSnapshotPath(), `${JSON.stringify(snap, null, 2)}\n`);
console.log([input.model?.display_name, formatUsage(snap)].filter(Boolean).join(" · "));
