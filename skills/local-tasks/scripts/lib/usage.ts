// Claude plan usage gate. Claude Code passes `rate_limits` only to the status line command, so
// scripts/statusline.ts stores a snapshot and the gate reads it back.

export type Window = { usedPercentage: number; resetsAt: string };

export type UsageSnapshot = { capturedAt: string; fiveHour?: Window; sevenDay?: Window };

export type UsageDecision =
  | { action: "proceed"; reason: string }
  | { action: "wait"; until: string; reason: string }
  | { action: "unknown"; reason: string };

export const USAGE_THRESHOLD = 80;
/** Older snapshots say too little about the current window. */
export const SNAPSHOT_MAX_AGE_MINUTES = 30;

function toIso(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    // Epoch seconds (milliseconds when already that large).
    return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  }
  if (typeof value === "string" && !Number.isNaN(Date.parse(value)))
    return new Date(value).toISOString();
  return null;
}

function toWindow(raw: unknown): Window | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const used = r.used_percentage;
  const resetsAt = toIso(r.resets_at ?? r.reset_at);
  if (typeof used !== "number" || !resetsAt) return undefined;
  return { usedPercentage: used, resetsAt };
}

/** Extracts the rate limit windows from the status line input; null when it carries none. */
export function snapshotFromStatusInput(input: unknown, now: Date): UsageSnapshot | null {
  if (!input || typeof input !== "object") return null;
  const limits = (input as Record<string, unknown>).rate_limits;
  if (!limits || typeof limits !== "object") return null;
  const l = limits as Record<string, unknown>;
  const fiveHour = toWindow(l.five_hour);
  const sevenDay = toWindow(l.seven_day);
  if (!fiveHour && !sevenDay) return null;
  return {
    capturedAt: now.toISOString(),
    ...(fiveHour && { fiveHour }),
    ...(sevenDay && { sevenDay }),
  };
}

export function evaluateUsage(
  snap: UsageSnapshot | null,
  now: Date,
  threshold = USAGE_THRESHOLD,
): UsageDecision {
  if (!snap?.fiveHour)
    return { action: "unknown", reason: "no usage snapshot with a 5-hour window" };
  const { usedPercentage, resetsAt } = snap.fiveHour;
  if (Date.parse(resetsAt) <= now.getTime())
    return { action: "proceed", reason: `the 5-hour window reset at ${resetsAt}` };
  const age = (now.getTime() - Date.parse(snap.capturedAt)) / 60_000;
  if (age > SNAPSHOT_MAX_AGE_MINUTES)
    return { action: "unknown", reason: `usage snapshot is ${Math.round(age)} minutes old` };
  if (usedPercentage >= threshold)
    return {
      action: "wait",
      until: resetsAt,
      reason: `5-hour usage ${usedPercentage}% >= ${threshold}%`,
    };
  return { action: "proceed", reason: `5-hour usage ${usedPercentage}% < ${threshold}%` };
}

/** One line for the status bar, e.g. "5h 42% (reset 17:00) · 7d 12%". */
export function formatUsage(snap: UsageSnapshot | null, timeZone?: string): string {
  if (!snap) return "";
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone });
  const parts: string[] = [];
  if (snap.fiveHour)
    parts.push(
      `5h ${Math.round(snap.fiveHour.usedPercentage)}% (reset ${time(snap.fiveHour.resetsAt)})`,
    );
  if (snap.sevenDay) parts.push(`7d ${Math.round(snap.sevenDay.usedPercentage)}%`);
  return parts.join(" · ");
}

/** Usage is per account, so the snapshot lives in the user's ~/.claude, shared by all projects. */
export function usageSnapshotPath(env: Record<string, string | undefined> = process.env): string {
  return env.CLAUDE_USAGE_SNAPSHOT ?? `${env.HOME}/.claude/state/usage.json`;
}
