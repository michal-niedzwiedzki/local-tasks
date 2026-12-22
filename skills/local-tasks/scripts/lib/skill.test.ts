import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseConfig } from "./config.ts";

const skill = join(import.meta.dir, "../..");
const read = (path: string) => readFileSync(join(skill, path), "utf8");

test("every subcommand in SKILL.md has its reference file, init included", () => {
  const rows = [...read("SKILL.md").matchAll(/^\| `(\w+)` \| `(references\/[\w-]+\.md)` \|/gm)];
  expect(rows.map((r) => r[1])).toContain("init");
  for (const [, , file] of rows) expect(existsSync(join(skill, file!))).toBe(true);
});

test("the config template parses and names all five settings", () => {
  const text = read("assets/CONFIG.md.example");
  expect(() => parseConfig(text)).not.toThrow();
  for (const key of ["default_branch", "check_cmd", "install_cmd", "review_gate", "required_checks"])
    expect(text).toMatch(new RegExp(`^${key}:`, "m"));
});
