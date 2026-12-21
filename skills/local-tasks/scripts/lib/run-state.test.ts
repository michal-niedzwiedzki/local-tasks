import { describe, expect, test } from "bun:test";
import { parseRunState } from "./run-state.ts";

const now = new Date("2026-10-12T10:00:00Z");

describe("parseRunState", () => {
  test("starts an empty run when there is no file or it is broken", () => {
    const empty = { startedAt: "2026-10-12T10:00:00.000Z", done: [], skip: [] };
    expect(parseRunState(null, now)).toEqual(empty);
    expect(parseRunState("{not json", now)).toEqual(empty);
  });

  test("keeps only string ids", () => {
    const text = JSON.stringify({ startedAt: "x", done: ["Z002", 3], skip: "Z004" });
    expect(parseRunState(text, now)).toEqual({ startedAt: "x", done: ["Z002"], skip: [] });
  });
});
