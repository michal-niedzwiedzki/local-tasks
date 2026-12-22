import { describe, expect, test } from "bun:test";
import { CODERABBIT, NO_BOT } from "./pr-gate.ts";
import { DEFAULT_CONFIG, parseConfig, reviewGateOf } from "./config.ts";

describe("parseConfig", () => {
  test("a missing file or front matter gives the defaults", () => {
    expect(parseConfig(null)).toEqual(DEFAULT_CONFIG);
    expect(parseConfig("# just prose")).toEqual(DEFAULT_CONFIG);
  });

  test("reads the keys and ignores unknown ones", () => {
    const c = parseConfig(
      `---\ndefault_branch: master\ncheck_cmd: "bun run check"\ninstall_cmd: bun install\nreview_gate: coderabbit\nrequired_checks: [check]\nmodels: { default: sonnet }\n---\nbody`,
    );
    expect(c).toEqual({
      defaultBranch: "master",
      checkCmd: "bun run check",
      installCmd: "bun install",
      reviewGate: "coderabbit",
      requiredChecks: ["check"],
    });
    expect(reviewGateOf(c)).toBe(CODERABBIT);
    expect(reviewGateOf(DEFAULT_CONFIG)).toBe(NO_BOT);
  });

  test("rejects an unknown review gate and a non-list required_checks", () => {
    expect(() => parseConfig("---\nreview_gate: copilot\n---")).toThrow("review_gate");
    expect(() => parseConfig("---\nrequired_checks: check\n---")).toThrow("required_checks");
  });
});

test("a map is not a list of checks", () => {
  expect(() => parseConfig("---\nrequired_checks: {check}\n---")).toThrow("required_checks");
});

test("errors name the line of the file", () => {
  expect(() => parseConfig("---\nrequired_checks:\n  - a\n---")).toThrow("line 3");
});
