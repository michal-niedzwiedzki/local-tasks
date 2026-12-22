# `init` Subcommand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/local-tasks init` asks about the settings and writes `docs/tasks/CONFIG.md`.

**Architecture:** An instruction file, `references/init.md`, listed in `SKILL.md`. It fills the existing `assets/CONFIG.md.example`. No script changes.

**Tech Stack:** Markdown instructions, `bun test` for the consistency test.

**Spec:** `docs/superpowers/specs/2026-12-22-init-command-design.md`

## Global Constraints

- Build on branch `feat/node-scripts`. The example is already moved to `skills/local-tasks/assets/CONFIG.md.example` (uncommitted).
- Five settings only: `default_branch`, `check_cmd`, `install_cmd`, `review_gate` (`none` | `coderabbit`), `required_checks`.
- Values come from the user or from detection, never from the example's samples.
- Front matter stays one `key: value` per line; strings double-quoted; lists on one line.

## Review Focus

1. `docs/tasks/CONFIG.md` already exists: nothing changes without confirmation, and notes below the front matter and unknown keys survive.
2. A repo with no `package.json`: no `npm` command is invented; `check_cmd` and `install_cmd` are `""`.
3. No `origin` or no `gh`: detection is skipped for that value, and `init` still asks.
4. A CI check name containing `,`, `:` or `#` (for example `test (ubuntu, 22)`): quoted, so it stays one list item.
5. A typed answer that the parser rejects: caught by the validation step before the commit.

---

### Task 1: The `init` subcommand

**Files:**
- Create: `skills/local-tasks/references/init.md`, `skills/local-tasks/scripts/lib/skill.test.ts`
- Modify: `skills/local-tasks/SKILL.md` (description at line 3, subcommand table, Settings section), `README.md` (subcommand list and the line about copying the example)

**Interfaces:**
- Consumes: `parseConfig(source)` from `scripts/lib/config.ts`.

- [ ] **Step 1: Commit what is pending** (the move, the link updates and these two documents): `docs: move the config example into the skill`. Leave `.vscode/` out.

- [ ] **Step 2: Write the failing test** `scripts/lib/skill.test.ts`

```ts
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
```

- [ ] **Step 3: Run** `bun test lib/skill.test.ts` from `scripts/`. Expected: the first test FAILS (no `init`), the second passes.

- [ ] **Step 4: Write `references/init.md`** with these steps:
  1. **Flags.** `--non-stop` does nothing here. With `--solo` ask nothing, use detected values with `review_gate: none`, and if `docs/tasks/CONFIG.md` exists, say so and stop.
  2. **Existing file.** Read it; its values are the recommended answers. Keep unknown keys and the text below the front matter. Show the changes and ask before writing.
  3. **Detect:**
     - `default_branch`: `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/`; else `main` or `master`, whichever exists.
     - package manager, by lockfile: `bun.lock`/`bun.lockb` → `bun`, `pnpm-lock.yaml` → `pnpm`, `yarn.lock` → `yarn`, otherwise `npm` if `package.json` exists.
     - `check_cmd`: a `check` script, else `test`, as `<pm> run <script>`; without `package.json`, the command CI runs, else `""`.
     - `install_cmd`: `<pm> install`; without `package.json`, `""`.
     - `required_checks`: `gh api "repos/{owner}/{repo}/commits/<default_branch>/check-runs" --jq '.check_runs[].name'`; on any failure `[]`.
     - `review_gate`: recommend `coderabbit` only if the repo has `.coderabbit.yaml`, else `none`.
  4. **Ask** with `AskUserQuestion` (at most four questions per call, so two calls), all five settings, detected value first and marked "(Recommended)". `required_checks` is multi-select over the detected names, with "none" as an option. Without that tool, ask in one message.
  5. **Write** `docs/tasks/CONFIG.md` (create the folder) from `assets/CONFIG.md.example`: replace each value, keep the comments, and replace the first comment block's "Example settings… Copy to…" lines with "Settings for the local-tasks skill." Quote strings; empty is `""`; lists are one line with each name quoted.
  6. **Validate:** with the scripts available, run `node <skill>/scripts/task-preflight.ts` (it loads the config); a `CONFIG.md:` error means fix the value and run it again. Without them, check the Global Constraints format by eye.
  7. **Commit** only that file on the default branch, `docs(tasks): add settings` (`update settings` if it existed), and push, as in `git.md`. Report the values written.

- [ ] **Step 5: Edit `SKILL.md`:** add the row ``| `init` | `references/init.md` | ask about the settings and write `docs/tasks/CONFIG.md` |`` before `create`; add `init` to the subcommand list in the description; in "Settings", say `init` creates the file.
- [ ] **Step 6: Edit `README.md`:** add `init` to the subcommand list; in Install, suggest `/local-tasks init` first and keep the link to the example for doing it by hand. Update the test count.
- [ ] **Step 7: Run** `NODE_BIN=$HOME/.nvm/versions/node/v26.11.1/bin/node bun test` from `scripts/`. Expected: all pass.

- [ ] **Step 8: Try it in a throwaway repo.** In a new temporary folder: a bare `origin.git`, a clone on `main` with a `package.json` containing a `check` script, a `package-lock.json`, and a copy of the skill at `.claude/skills/local-tasks`, committed and pushed. Run `claude -p "/local-tasks init --solo" --permission-mode auto`.
  Expected: `docs/tasks/CONFIG.md` with `default_branch: main`, `check_cmd: "npm run check"`, `install_cmd: "npm install"`, `review_gate: none`, `required_checks: []`, committed and pushed to the temporary origin.
  Run it again. Expected: the file is unchanged and no new commit.
  This starts real Claude sessions and uses plan usage. The interactive questions are not covered by it.

- [ ] **Step 9: Commit** `feat: add the init subcommand`
