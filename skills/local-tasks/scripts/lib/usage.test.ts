import { describe, expect, test } from "bun:test";
import {
  evaluateUsage,
  formatUsage,
  snapshotFromStatusInput,
  usageSnapshotPath,
  type UsageSnapshot,
} from "./usage.ts";

const now = new Date("2026-10-12T12:00:00Z");

describe("snapshotFromStatusInput", () => {
  test("reads epoch seconds and ISO resets_at", () => {
    const input = {
      rate_limits: {
        five_hour: { used_percentage: 42.5, resets_at: 1_791_820_800 },
        seven_day: { used_percentage: 12, resets_at: "2026-10-15T00:00:00Z" },
      },
    };
    expect(snapshotFromStatusInput(input, now)).toEqual({
      capturedAt: "2026-10-12T12:00:00.000Z",
      fiveHour: { usedPercentage: 42.5, resetsAt: new Date(1_791_820_800_000).toISOString() },
      sevenDay: { usedPercentage: 12, resetsAt: "2026-10-15T00:00:00.000Z" },
    });
  });

  test("returns null without usable rate limits", () => {
    expect(snapshotFromStatusInput({ model: {} }, now)).toBeNull();
    expect(
      snapshotFromStatusInput({ rate_limits: { five_hour: { used_percentage: "x" } } }, now),
    ).toBeNull();
    expect(snapshotFromStatusInput(null, now)).toBeNull();
  });
});

describe("evaluateUsage", () => {
  const snap = (
    used: number,
    resetsAt = "2026-10-12T14:00:00Z",
    capturedAt = "2026-10-12T11:55:00Z",
  ) => ({ capturedAt, fiveHour: { usedPercentage: used, resetsAt } }) satisfies UsageSnapshot;

  test("proceeds below the threshold and waits at or above it", () => {
    expect(evaluateUsage(snap(79), now).action).toBe("proceed");
    expect(evaluateUsage(snap(80), now)).toEqual({
      action: "wait",
      until: "2026-10-12T14:00:00Z",
      reason: "5-hour usage 80% >= 80%",
    });
  });

  test("proceeds once the window has reset, even from an old snapshot", () => {
    expect(
      evaluateUsage(snap(99, "2026-10-12T11:00:00Z", "2026-10-12T06:00:00Z"), now).action,
    ).toBe("proceed");
  });

  test("is unknown without a snapshot or with a stale one", () => {
    expect(evaluateUsage(null, now).action).toBe("unknown");
    expect(evaluateUsage(snap(10, undefined, "2026-10-12T11:00:00Z"), now).action).toBe("unknown");
  });
});

describe("formatUsage", () => {
  test("formats both windows", () => {
    const s: UsageSnapshot = {
      capturedAt: "x",
      fiveHour: { usedPercentage: 41.6, resetsAt: "2026-10-12T15:00:00Z" },
      sevenDay: { usedPercentage: 12.2, resetsAt: "2026-10-15T00:00:00Z" },
    };
    expect(formatUsage(s, "UTC")).toBe("5h 42% (reset 15:00) · 7d 12%");
    expect(formatUsage(null)).toBe("");
  });
});

describe("usageSnapshotPath", () => {
  test("defaults to ~/.claude/state and honours the override", () => {
    expect(usageSnapshotPath({ HOME: "/home/u" })).toBe("/home/u/.claude/state/usage.json");
    expect(usageSnapshotPath({ HOME: "/home/u", CLAUDE_USAGE_SNAPSHOT: "/tmp/u.json" })).toBe(
      "/tmp/u.json",
    );
  });
});
