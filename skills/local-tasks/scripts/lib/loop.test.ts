import { describe, expect, test } from "bun:test";
import {
  isRateLimited,
  isUnattendable,
  parseLoopArgs,
  repairCommands,
  sessionOutcome,
} from "./loop.ts";

const repo = { defaultBranch: "main", installCmd: "bun install" };

describe("parseLoopArgs", () => {
  test("defaults and explicit values", () => {
    expect(parseLoopArgs([])).toEqual({
      maxTasks: 5,
      resume: false,
      dryRun: false,
      model: undefined,
      permissionMode: "auto",
    });
    const o = parseLoopArgs(["--max-tasks", "2", "--resume", "--dry-run", "--model", "opus"]);
    expect(o).toMatchObject({ maxTasks: 2, resume: true, dryRun: true, model: "opus" });
  });

  test("rejects a missing or invalid value", () => {
    expect(() => parseLoopArgs(["--max-tasks"])).toThrow("needs a value");
    expect(() => parseLoopArgs(["--max-tasks", "0"])).toThrow("positive integer");
    expect(() => parseLoopArgs(["--model", "--resume"])).toThrow("needs a value");
  });
});

describe("isRateLimited", () => {
  test("matches only the limit notice of a failed session", () => {
    expect(isRateLimited("... 5-hour limit reached ∙ resets 3am", 1)).toBe(true);
    expect(isRateLimited("5-hour limit reached", 0)).toBe(false);
    expect(isRateLimited("implemented the API rate limiter", 1)).toBe(false);
  });
});

describe("repairCommands", () => {
  test("repairs the safe problems with the configured branch and install command", () => {
    const problems = [
      { code: "wrong-branch", severity: "fix" },
      { code: "default-behind", severity: "fix" },
    ];
    expect(repairCommands(problems, repo)).toEqual([
      ["git", "switch", "main"],
      ["git", "switch", "main"],
      ["git", "pull", "--ff-only"],
      ["bun", "install"],
    ]);
    expect(repairCommands(problems.slice(1), { ...repo, installCmd: "" })).toEqual([
      ["git", "switch", "main"],
      ["git", "pull", "--ff-only"],
    ]);
  });

  test("returns null when anything needs the agent or a human", () => {
    expect(repairCommands([{ code: "dirty-task-files", severity: "fix" }], repo)).toBeNull();
    expect(repairCommands([{ code: "gh-auth", severity: "stop" }], repo)).toBeNull();
  });
});

describe("sessionOutcome and isUnattendable", () => {
  test("done only when archived on the default branch; the limit means retry", () => {
    expect(sessionOutcome({ archivedOnDefault: true, rateLimited: true })).toBe("done");
    expect(sessionOutcome({ archivedOnDefault: false, rateLimited: true })).toBe("retry");
    expect(sessionOutcome({ archivedOnDefault: false, rateLimited: false })).toBe("skip");
  });

  test("the loop never starts a grilling session", () => {
    expect(isUnattendable({ next: "impl" })).toBe(true);
    expect(isUnattendable({ next: "grill" })).toBe(false);
  });
});
