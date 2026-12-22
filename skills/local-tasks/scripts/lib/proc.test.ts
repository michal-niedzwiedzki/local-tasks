import { expect, test } from "bun:test";
import { capture, run } from "./proc.ts";

test("returns output over 1 MB whole", async () => {
  const r = await run(process.execPath, ["-e", "process.stdout.write('x'.repeat(3_000_000))"]);
  expect(r.exitCode).toBe(0);
  expect(r.stdout.length).toBe(3_000_000);
});

test("reports a failing or missing command without throwing", async () => {
  expect((await run(process.execPath, ["-e", "process.exit(3)"])).exitCode).toBe(3);
  expect((await run("no-such-command-zz", [])).exitCode).toBe(127);
});

test("capture rejects on a non-zero exit", async () => {
  await expect(capture(process.execPath, ["-e", "process.exit(1)"])).rejects.toThrow();
});
