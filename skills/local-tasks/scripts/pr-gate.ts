// Prints the merge verdict of a PR as JSON (see lib/pr-gate.ts). The review bot and the required
// CI checks come from docs/tasks/CONFIG.md (review_gate, required_checks).
// Usage: node <skill>/scripts/pr-gate.ts [<pr number or branch>]   (default: the current branch)
// Exit code: 0 merge, 1 fix, 2 wait, 3 already merged, 4 closed.
import { loadConfig, reviewGateOf } from "./lib/config.ts";
import { evaluatePrGate, openThreads, type Check, type PrData, type Thread } from "./lib/pr-gate.ts";
import { capture } from "./lib/proc.ts";

const config = await loadConfig();
const review = reviewGateOf(config);
const target = process.argv[2] ?? (await capture("git", ["rev-parse", "--abbrev-ref", "HEAD"])).trim();

type ViewJson = {
  number: number;
  state: PrData["state"];
  isDraft: boolean;
  mergeable: PrData["mergeable"];
  headRefOid: string;
  commits: { committedDate: string; oid: string }[];
  reviews: { author: { login: string }; commit: { oid: string } | null }[];
  statusCheckRollup: {
    __typename: string;
    name?: string;
    context?: string;
    status?: string;
    conclusion?: string | null;
    state?: string;
  }[];
};

const view =
  JSON.parse(
    await capture("gh", [
      "pr",
      "view",
      target,
      "--json",
      "number,state,isDraft,mergeable,headRefOid,commits,reviews,statusCheckRollup",
    ]),
  ) as ViewJson;
const repo = JSON.parse(await capture("gh", ["repo", "view", "--json", "owner,name"])) as {
  owner: { login: string };
  name: string;
};

const threadsQuery = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) {
    reviewThreads(first: 100) { pageInfo { hasNextPage } nodes { isResolved isOutdated
      comments(first: 100) { pageInfo { hasNextPage } nodes { url author { login } } } } } } } }`;
const threadsJson =
  JSON.parse(
    await capture("gh", [
      "api",
      "graphql",
      "-f",
      `query=${threadsQuery}`,
      "-f",
      `owner=${repo.owner.login}`,
      "-f",
      `name=${repo.name}`,
      "-F",
      `number=${view.number}`,
    ]),
  ) as {
    data: {
      repository: {
        pullRequest: {
          reviewThreads: {
            pageInfo: { hasNextPage: boolean };
            nodes: {
              isResolved: boolean;
              isOutdated: boolean;
              comments: {
                pageInfo: { hasNextPage: boolean };
                nodes: { url: string; author: { login: string } | null }[];
              };
            }[];
          };
        };
      };
    };
  };

const reviewThreads = threadsJson.data.repository.pullRequest.reviewThreads;
const threads: Thread[] = reviewThreads.nodes.map((t) => ({
  isResolved: t.isResolved,
  isOutdated: t.isOutdated,
  authors: t.comments.nodes.map((c) => c.author?.login ?? ""),
  url: t.comments.nodes[0]?.url,
}));

const checks: Check[] = view.statusCheckRollup.map((c) =>
  c.__typename === "StatusContext"
    ? { kind: "status", name: c.context ?? "", state: c.state ?? "" }
    : { kind: "run", name: c.name ?? "", status: c.status ?? "", conclusion: c.conclusion ?? null },
);

const pr: PrData = {
  number: view.number,
  state: view.state,
  isDraft: view.isDraft,
  mergeable: view.mergeable,
  headCommittedAt: view.commits.at(-1)?.committedDate ?? new Date().toISOString(),
  reviewedBefore: view.reviews.some((r) => r.author.login === review.bot),
  checks,
  threads,
  threadsTruncated:
    reviewThreads.pageInfo.hasNextPage ||
    reviewThreads.nodes.some((t) => t.comments.pageInfo.hasNextPage),
};

const result = evaluatePrGate(pr, config.requiredChecks, new Date(), review);
const open = openThreads(threads, review).map((t) => t.url);
console.log(JSON.stringify({ pr: view.number, ...result, openThreads: open }, null, 2));
const codes = { merge: 0, fix: 1, wait: 2, merged: 3, closed: 4 } as const;
process.exitCode = codes[result.verdict];
