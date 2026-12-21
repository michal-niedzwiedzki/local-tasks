// Small git helpers shared by the entry scripts (thin I/O, covered by the dry runs in the docs).
import { $ } from "bun";
import type { Config } from "./config.ts";

/** Default branch: CONFIG.md wins, then origin/HEAD, then "main". */
export async function resolveDefaultBranch(config: Config): Promise<string> {
  if (config.defaultBranch) return config.defaultBranch;
  const head = await $`git symbolic-ref --short refs/remotes/origin/HEAD`.nothrow().quiet();
  const name = head.stdout.toString().trim().replace(/^origin\//, "");
  return head.exitCode === 0 && name ? name : "main";
}
