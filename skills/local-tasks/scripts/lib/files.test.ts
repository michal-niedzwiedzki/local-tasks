import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTextIfExists, writeTextFile } from "./files.ts";

test("writes into folders that do not exist yet, and reads a missing file as null", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "lt-")), ".claude/state/run.json");
  expect(await readTextIfExists(path)).toBeNull();
  await writeTextFile(path, "{}\n");
  expect(await readTextIfExists(path)).toBe("{}\n");
});

test("drops a byte order mark, which would hide the front matter", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "lt-")), "CONFIG.md");
  await writeTextFile(path, "\uFEFF---\n");
  expect(await readTextIfExists(path)).toBe("---\n");
});
