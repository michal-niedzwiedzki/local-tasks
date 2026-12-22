import { describe, expect, test } from "bun:test";
import { parseFrontMatter } from "./front-matter.ts";

describe("parseFrontMatter", () => {
  test("reads scalars, quotes, lists and comments", () => {
    expect(
      parseFrontMatter(
        [
          "# header",
          "id: Z1-A",
          'title: "Say \\"hi\\": # not a comment"   # comment',
          "note: 'it''s'",
          "model: sonnet -> opus",
          "tag: a#b",
          'depends_on: [Z1-A, "Z2-B", ]',
          "required_checks: []",
          "install_cmd:",
          "other: ~",
          "models: { default: sonnet }",
          "flag: true",
        ].join("\r\n"),
      ),
    ).toEqual({
      id: "Z1-A",
      title: 'Say "hi": # not a comment',
      note: "it's",
      model: "sonnet -> opus",
      tag: "a#b",
      depends_on: ["Z1-A", "Z2-B"],
      required_checks: [],
      install_cmd: null,
      other: null,
      models: {},
      flag: "true",
    });
  });

  test.each([
    ["depends_on:\n  - Z1-A", "line 2"],
    ["depends_on:\n- Z1-A", "line 2"],
    ["summary: |", "line 1"],
    ["summary: >", "line 1"],
    ['title: "open', "line 1"],
    ['title: "a" b', "line 1"],
    ["depends_on: [Z1-A", "line 1"],
    ["depends_on: [[Z1-A]]", "line 1"],
    ["blocked: unquoted: colon", "line 1"],
    ["title: *ref", "line 1"],
    ["key:value", "line 1"],
    ["id: a\nid: b", "line 2"],
  ])("rejects %j", (source, where) => {
    expect(() => parseFrontMatter(source)).toThrow(where);
  });
});

describe("review findings", () => {
  test("bare false and Null mean no value, as in YAML", () => {
    expect(parseFrontMatter("a: false\nb: False\nc: Null\nd: NULL")).toEqual({
      a: null,
      b: null,
      c: null,
      d: null,
    });
  });

  test("rejects a comment inside a list", () => {
    expect(() => parseFrontMatter("required_checks: [a, b # c]")).toThrow("line 1");
  });
});
