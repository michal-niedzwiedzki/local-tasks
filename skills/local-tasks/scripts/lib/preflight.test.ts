import { describe, expect, test } from "bun:test";
import { assessPreflight, isTaskFile, type RepoState } from "./preflight.ts";

const clean: RepoState = {
  fetchOk: true,
  hasOrigin: true,
  ghAuthenticated: true,
  defaultBranch: "main",
  currentBranch: "main",
  dirtyFiles: [],
  defaultAhead: 0,
  defaultBehind: 0,
  branchAhead: null,
  branchBehind: null,
};

const codes = (s: Partial<RepoState>, opts = { expectedBranch: "main", taskId: "Z4-LOGIN" }) =>
  assessPreflight({ ...clean, ...s }, opts).problems.map((p) => `${p.severity}:${p.code}`);

describe("isTaskFile", () => {
  test("matches anything inside the task folder, open or archived", () => {
    expect(isTaskFile("docs/tasks/Z4-LOGIN/task.md", "Z4-LOGIN")).toBe(true);
    expect(isTaskFile("docs/tasks/Z4-LOGIN/spec.md", "Z4-LOGIN")).toBe(true);
    expect(isTaskFile("docs/tasks/archive/Z4-LOGIN/plan.md", "Z4-LOGIN")).toBe(true);
    expect(isTaskFile("docs/tasks/Z4-LOGIN-2/task.md", "Z4-LOGIN")).toBe(false);
    expect(isTaskFile("src/app.ts", "Z4-LOGIN")).toBe(false);
  });
});

describe("assessPreflight", () => {
  test("a clean repo on the expected branch passes", () => {
    expect(assessPreflight(clean, { expectedBranch: "main" })).toEqual({
      ok: true,
      expectedBranch: "main",
      problems: [],
    });
  });

  test("stops on missing remote, failed fetch and missing gh login", () => {
    expect(codes({ hasOrigin: false, fetchOk: false, ghAuthenticated: false })).toEqual([
      "stop:no-remote",
      "stop:fetch",
      "stop:gh-auth",
    ]);
  });

  test("leftover files of the task are fixable, foreign changes stop the run", () => {
    expect(codes({ dirtyFiles: ["docs/tasks/Z4-LOGIN/task.md"] })).toEqual([
      "fix:dirty-task-files",
    ]);
    expect(codes({ dirtyFiles: ["docs/tasks/Z4-LOGIN/task.md", "src/app.ts"] })).toEqual([
      "stop:dirty",
    ]);
  });

  test("the loop's own state files do not count as uncommitted work", () => {
    expect(codes({ dirtyFiles: [".claude/state/run.json", ".claude/state/logs/x.log"] })).toEqual([]);
    expect(codes({ dirtyFiles: [".claude/state/run.json", "src/app.ts"] })).toEqual(["stop:dirty"]);
  });

  test("unpushed or behind default branch is fixable, a diverged one stops", () => {
    expect(codes({ defaultAhead: 2 })).toEqual(["fix:default-ahead"]);
    expect(codes({ defaultBehind: 1 })).toEqual(["fix:default-behind"]);
    expect(codes({ defaultAhead: 1, defaultBehind: 1 })).toEqual(["stop:default-diverged"]);
  });

  test("the wrong branch is fixable; a diverged task branch stops", () => {
    expect(codes({ currentBranch: "feat/z4-login" })).toEqual(["fix:wrong-branch"]);
    const onBranch = { currentBranch: "feat/z4-login" };
    const opts = { expectedBranch: "feat/z4-login", taskId: "Z4-LOGIN" };
    expect(codes({ ...onBranch, branchAhead: 1, branchBehind: 1 }, opts)).toEqual([
      "stop:branch-diverged",
    ]);
    expect(codes({ ...onBranch, branchAhead: 0, branchBehind: 3 }, opts)).toEqual([
      "fix:branch-behind",
    ]);
  });
});
