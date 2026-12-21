// Merge gate for task PRs. Use it when branch protection is not available (or not trusted): the
// conditions that GitHub would enforce are checked here. The review bot is configurable
// (`review_gate` in docs/tasks/CONFIG.md); with no bot, every unresolved thread blocks the merge.

export const REVIEW_BOT = "coderabbitai";
export const REVIEW_CONTEXT = "CodeRabbit";
/** A commit the review bot never reported on (it may skip docs-only pushes) counts after this long. */
export const REVIEW_GRACE_MINUTES = 20;

export type ReviewGate = {
  /** Login of the bot whose threads must be resolved; null = no bot, any unresolved thread blocks. */
  bot: string | null;
  /** Name of the bot's status check; null = no bot check to wait for. */
  context: string | null;
};

export const CODERABBIT: ReviewGate = { bot: REVIEW_BOT, context: REVIEW_CONTEXT };
export const NO_BOT: ReviewGate = { bot: null, context: null };

export type Check =
  | { kind: "run"; name: string; status: string; conclusion: string | null }
  | { kind: "status"; name: string; state: string };

export type Thread = { isResolved: boolean; isOutdated: boolean; authors: string[]; url?: string };

export type PrData = {
  number: number;
  state: "OPEN" | "CLOSED" | "MERGED";
  isDraft: boolean;
  mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN";
  headCommittedAt: string;
  /** Some earlier commit of this PR got a CodeRabbit review. */
  reviewedBefore: boolean;
  checks: Check[];
  threads: Thread[];
  /** More threads or comments than one query page: the thread list cannot be trusted. */
  threadsTruncated: boolean;
};

export type Verdict = "merge" | "wait" | "fix" | "merged" | "closed";

export type GateResult = { verdict: Verdict; reasons: string[] };

const FAILED = new Set([
  "FAILURE",
  "ERROR",
  "CANCELLED",
  "TIMED_OUT",
  "ACTION_REQUIRED",
  "STARTUP_FAILURE",
  "STALE",
]);

function checkState(c: Check): "ok" | "pending" | "failed" {
  if (c.kind === "status") {
    if (FAILED.has(c.state)) return "failed";
    return c.state === "SUCCESS" ? "ok" : "pending";
  }
  if (c.status !== "COMPLETED") return "pending";
  return c.conclusion && FAILED.has(c.conclusion) ? "failed" : "ok";
}

/** Threads that block the merge: with a bot, those where it spoke last; without, every open one. */
export function openThreads(threads: Thread[], review: ReviewGate): Thread[] {
  return threads.filter((t) => !t.isResolved && (review.bot === null || t.authors.at(-1) === review.bot));
}

export function evaluatePrGate(
  pr: PrData,
  requiredChecks: string[],
  now: Date,
  review: ReviewGate = CODERABBIT,
): GateResult {
  if (pr.state === "MERGED") return { verdict: "merged", reasons: [] };
  if (pr.state === "CLOSED") return { verdict: "closed", reasons: ["PR is closed without merge"] };

  const fix: string[] = [];
  const wait: string[] = [];

  if (pr.isDraft) fix.push("PR is a draft: `gh pr ready`");
  if (pr.mergeable === "CONFLICTING")
    fix.push("merge conflict with the base branch: merge master in");
  if (pr.mergeable === "UNKNOWN") wait.push("GitHub is still computing mergeability");

  for (const c of pr.checks) {
    const s = checkState(c);
    if (s === "failed") fix.push(`check "${c.name}" failed`);
    if (s === "pending") wait.push(`check "${c.name}" is pending`);
  }
  for (const name of requiredChecks) {
    if (name === review.context || pr.checks.some((c) => c.name === name)) continue;
    wait.push(`required check "${name}" has not reported yet`);
  }

  if (review.context && !pr.checks.some((c) => c.name === review.context)) {
    const age = (now.getTime() - new Date(pr.headCommittedAt).getTime()) / 60_000;
    if (!pr.reviewedBefore || age < REVIEW_GRACE_MINUTES)
      wait.push(`${review.context} has not reported on the head commit yet`);
  }

  if (pr.threadsTruncated)
    fix.push("too many review threads or comments to verify automatically: check the PR by hand");

  const open = openThreads(pr.threads, review);
  if (open.length > 0)
    fix.push(
      review.bot
        ? `${open.length} unresolved review thread(s) where ${review.bot} spoke last: fix or answer, then resolve`
        : `${open.length} unresolved review thread(s): fix or answer, then resolve`,
    );

  if (fix.length > 0) return { verdict: "fix", reasons: [...fix, ...wait] };
  if (wait.length > 0) return { verdict: "wait", reasons: wait };
  return { verdict: "merge", reasons: [] };
}
