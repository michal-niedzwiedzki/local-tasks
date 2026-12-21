import { describe, expect, test } from "bun:test";
import { NO_BOT, evaluatePrGate, type PrData } from "./pr-gate.ts";

const now = new Date("2026-10-12T12:00:00Z");

const green: PrData = {
  number: 5,
  state: "OPEN",
  isDraft: false,
  mergeable: "MERGEABLE",
  headCommittedAt: "2026-10-12T11:50:00Z",
  reviewedBefore: true,
  checks: [
    { kind: "run", name: "check", status: "COMPLETED", conclusion: "SUCCESS" },
    { kind: "status", name: "CodeRabbit", state: "SUCCESS" },
  ],
  threads: [{ isResolved: true, isOutdated: false, authors: ["coderabbitai"] }],
  threadsTruncated: false,
};

const gate = (over: Partial<PrData>) => evaluatePrGate({ ...green, ...over }, ["check"], now);

describe("evaluatePrGate", () => {
  test("merges a green PR with resolved threads", () => {
    expect(gate({})).toEqual({ verdict: "merge", reasons: [] });
  });

  test("reports merged and closed PRs", () => {
    expect(gate({ state: "MERGED" }).verdict).toBe("merged");
    expect(gate({ state: "CLOSED" }).verdict).toBe("closed");
  });

  test("waits for pending checks, a missing CI check and mergeability", () => {
    const r = gate({
      mergeable: "UNKNOWN",
      checks: [{ kind: "status", name: "CodeRabbit", state: "PENDING" }],
    });
    expect(r.verdict).toBe("wait");
    expect(r.reasons).toEqual([
      "GitHub is still computing mergeability",
      'check "CodeRabbit" is pending',
      'required check "check" has not reported yet',
    ]);
  });

  test("asks for a fix on failed checks, conflicts, drafts and open threads", () => {
    const r = gate({
      isDraft: true,
      mergeable: "CONFLICTING",
      checks: [
        { kind: "run", name: "check", status: "COMPLETED", conclusion: "FAILURE" },
        { kind: "status", name: "CodeRabbit", state: "SUCCESS" },
      ],
      threads: [{ isResolved: false, isOutdated: false, authors: ["coderabbitai"] }],
    });
    expect(r.verdict).toBe("fix");
    expect(r.reasons).toHaveLength(4);
  });

  test("fails closed on stale checks and truncated thread lists", () => {
    const stale = [
      { kind: "run" as const, name: "check", status: "COMPLETED", conclusion: "STALE" },
      green.checks[1]!,
    ];
    expect(gate({ checks: stale }).verdict).toBe("fix");
    expect(gate({ threadsTruncated: true }).verdict).toBe("fix");
  });

  test("an unresolved thread answered by us does not block", () => {
    const threads = [{ isResolved: false, isOutdated: false, authors: ["coderabbitai", "me"] }];
    expect(gate({ threads }).verdict).toBe("merge");
  });

  test("a head commit CodeRabbit skipped counts only after the grace period", () => {
    const checks = [green.checks[0]!];
    expect(gate({ checks }).verdict).toBe("wait");
    expect(gate({ checks, headCommittedAt: "2026-10-12T11:30:00Z" }).verdict).toBe("merge");
    expect(
      gate({ checks, headCommittedAt: "2026-10-12T11:30:00Z", reviewedBefore: false }).verdict,
    ).toBe("wait");
  });

  test("without a review bot, any unresolved thread blocks and no bot check is awaited", () => {
    const checks = [green.checks[0]!];
    const open = [{ isResolved: false, isOutdated: false, authors: ["alice"] }];
    const noBot = (over: Partial<PrData>) =>
      evaluatePrGate({ ...green, checks, ...over }, ["check"], now, NO_BOT);
    expect(noBot({}).verdict).toBe("merge");
    expect(noBot({ threads: open }).verdict).toBe("fix");
    expect(noBot({ threads: [{ ...open[0]!, isOutdated: true }] }).verdict).toBe("fix");
  });
});
