# Node-compatible Scripts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The local-tasks scripts run under real Node and under Bun from one code path.

**Architecture:** Replace every Bun API with `node:` modules behind three small helpers: a front-matter parser, a process runner and file helpers. Entry-script tests run each script against a temporary fixture repo, with fake `gh` and `claude` executables, under Bun and real Node.

**Tech Stack:** TypeScript run directly (Node type stripping or Bun), `node:` standard library, `bun test`.

**Spec:** `docs/superpowers/specs/2026-12-22-node-compatible-scripts-design.md`

All paths below are relative to `skills/local-tasks/` unless they start with `/` or are a root file (`README.md`, `CONFIG.md.example`).

## Global Constraints

- Minimum Node 22.18. No build step, no runtime config option, no dependencies for users.
- No separate Bun and Node code paths. No change in what any script does (exit codes, JSON shape).
- Only `*.test.ts` may import from `bun` or `bun:test`.
- Type imports use `import type` or inline `type`; no enums, namespaces or parameter properties (Node only strips types). Local imports keep the `.ts` extension.
- Scripts that print JSON set `process.exitCode` instead of calling `process.exit()`, so piped output is not cut off.
- Windows is not verified (`claude` installed by npm is a `.cmd` there).
- Work on branch `feat/node-scripts`, not `main`.
- Test command (from `scripts/`): `NODE_BIN=$HOME/.nvm/versions/node/v26.11.1/bin/node bun test`. A bare `node` on this machine may be Bun.

## Review Focus

1. An existing task file with a block list (`depends_on:` then `- Z1-A`): reported as an error naming the line, never read as no dependencies. (Task 1)
2. `git` or `gh` output over 1 MB: returned whole. (Task 2)
3. A missing executable such as `gh`: exit code 127 and a normal report, not a crash. (Task 2)
4. A fresh repo without `.claude/state/`: writes create the folders. (Task 2)
5. A host project whose `package.json` says `"type": "commonjs"`: scripts still run. (Task 3)

---

### Task 1: Front-matter parser

**Files:**
- Create: `scripts/lib/front-matter.ts`, `scripts/lib/front-matter.test.ts`
- Modify: `scripts/lib/tasks.ts:86` (`Bun.YAML.parse`), `scripts/lib/config.ts:35`

**Interfaces:**
- Produces: `parseFrontMatter(source: string): Record<string, string | string[] | null>`. Takes the text between the `---` lines. Throws `Error` with message `line <n>: <what>` (1-based within that text).

Rules:
- A line is blank, a comment, or `key: value` at column 0 (space after the colon required).
- Empty, `null` and `~` give `null`. `[]` and one-line `[a, "b, c"]` give `string[]`; a trailing comma is allowed.
- Double-quoted values use `JSON.parse` escapes; single-quoted values turn `''` into `'`.
- `#` starts a comment only at line start or after whitespace, outside quotes.
- Other bare values are strings, including numbers and booleans.
- A one-line `{...}` value gives `null` (ignored).
- Errors: indented line, `- ` item, `|` or `>` value, unterminated quote, list or brace, text after a closing quote or bracket, nested list, bare value containing `: ` or starting with one of `&`, `*`, `!`, `%`, `@`, a backtick, and duplicate key.

- [ ] **Step 1: Write the failing tests** in `scripts/lib/front-matter.test.ts`

```ts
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
      models: null,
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
```

- [ ] **Step 2: Run** `bun test lib/front-matter.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `parseFrontMatter`** in `scripts/lib/front-matter.ts`.
- [ ] **Step 4: Use it** in `tasks.ts` and `config.ts`. `tasks.ts` keeps its "front matter is not valid YAML (quote free-text values): …" message. `config.ts` throws `CONFIG.md: <parser message>`.
- [ ] **Step 5: Run** `bun test`. Expected: all pass, including the existing `tasks` and `config` tests unchanged.
- [ ] **Step 6: Commit** `feat: parse front matter without Bun.YAML`

---

### Task 2: Process and file helpers, ported libraries

**Files:**
- Create: `scripts/lib/proc.ts`, `scripts/lib/proc.test.ts`, `scripts/lib/files.ts`, `scripts/lib/files.test.ts`
- Modify: `scripts/lib/git.ts`, `scripts/lib/run-state.ts`, `scripts/lib/tasks.ts:259-283` (`loadTasks`)
- Test: `scripts/lib/tasks.test.ts`

**Interfaces:**
- Produces, in `proc.ts`:
  - `type RunResult = { exitCode: number; stdout: string; stderr: string }`
  - `run(cmd: string, args: string[]): Promise<RunResult>` never rejects for a failing or missing command (missing: 127). `execFile`, `maxBuffer` 64 MiB, no shell.
  - `capture(cmd: string, args: string[]): Promise<string>` returns stdout; rejects with stderr on a non-zero exit.
  - `runInherit(cmd: string, args: string[]): Promise<number>` shows output, returns the exit code (missing: 127).
- Produces, in `files.ts`:
  - `readTextIfExists(path: string): Promise<string | null>`
  - `writeTextFile(path: string, text: string): Promise<void>` creates parent folders.
- `resolveDefaultBranch`, `readRunState`, `writeRunState`, `loadTasks` keep their signatures.

- [ ] **Step 1: Write the failing tests**

`scripts/lib/proc.test.ts`:

```ts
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
```

`scripts/lib/files.test.ts`:

```ts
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
```

Add to `scripts/lib/tasks.test.ts` a `loadTasks` test on a temporary folder: a missing root gives `{ tasks: [], errors: [] }`; with `Z1-A/task.md`, `archive/Z2-B/task.md` (status `done`), an empty folder `Z3-C/` and `.hidden/task.md`, the ids are `["Z1-A", "Z2-B"]` and `errors` is `[]`.

- [ ] **Step 2: Run** `bun test`. Expected: the new `proc` and `files` tests FAIL (module not found). The `loadTasks` test passes already, which pins current behaviour.
- [ ] **Step 3: Implement** `proc.ts` and `files.ts`.
- [ ] **Step 4: Port** `git.ts` and `run-state.ts` to the helpers, and `loadTasks` to `readdirSync` + `existsSync` (skip names starting with `.` and `archive`; keep `/`-joined paths, which the folder check splits on).
- [ ] **Step 5: Run** `bun test`. Expected: all pass.
- [ ] **Step 6: Commit** `refactor: port script libraries to node APIs`

---

### Task 3: Entry scripts under both runtimes

**Files:**
- Create: `scripts/entry.test.ts`, `scripts/package.json` (`{"type": "module"}`)
- Modify: `scripts/{pr-gate,statusline,task-loop,task-next,task-preflight,usage-gate}.ts`, `scripts/tsconfig.json` (add `"erasableSyntaxOnly": true`, `"verbatimModuleSyntax": true`)

**Interfaces:**
- Consumes: `run`, `capture`, `runInherit`, `readTextIfExists`, `writeTextFile` from Task 2.

Replacements: `$` and `Bun.spawn` → `proc.ts` (`task-loop` uses `node:child_process` `spawn` for the session, so it can stream to the terminal and the log with `createWriteStream`, creating the log folder first); `Bun.file`/`Bun.write` → `files.ts`; `Bun.stdin.text()` → collect `process.stdin`; `Bun.sleep` → `setTimeout` from `node:timers/promises`; `import.meta.dir` → `import.meta.dirname`; child scripts start with `process.execPath`, not `"bun"`. A missing `claude` must still end the loop with an error.

- [ ] **Step 1: Write `scripts/entry.test.ts`**

Runtimes: `[process.execPath, ...(process.env.NODE_BIN ? [process.env.NODE_BIN] : [])]`, each test repeated with `describe.each`.

Fixture, built per test in a temp folder:
- a bare `origin.git` and a clone on branch `main`;
- a `package.json` with `{"type": "commonjs"}`;
- a **copy** of `scripts/` (without tests) at `.claude/skills/local-tasks/scripts/`, so the host's CommonJS setting applies to it;
- `docs/tasks/Z1-A/task.md`: `id: Z1-A`, `title: "A: first"`, `type: chore`, `status: specified`;
- `bin/gh` and `bin/claude`, executable `#!/bin/sh` fakes, first on `PATH`;
- `.gitignore` with `.claude/state/` and `bin/`; everything else committed and pushed, so preflight sees a clean tree;
- `HOME` and `CLAUDE_USAGE_SNAPSHOT` pointing inside the temp folder, outside the clone.

Fake `gh`: `auth status` exits 0; `pr view` prints an OPEN, non-draft, MERGEABLE PR number 7 with one successful `CheckRun` named `check`; `repo view` prints `{"owner":{"login":"o"},"name":"r"}`; `api graphql` prints an empty `reviewThreads` with `hasNextPage: false`. Fake `claude`: prints `session ran` and exits 0.

Cases and assertions:

| Test | Run | Assert |
|---|---|---|
| `task-next lists the task` | `task-next.ts` | exit 0; `candidates[0]` has `id: "Z1-A"`, `next: "impl"`; `errors: []` |
| `preflight passes on a clean repo` | `task-preflight.ts` | exit 0; `ok: true` |
| `preflight reports a missing gh` | same, `PATH` holding only a link to `git` | exit is not 0; stdout parses as JSON; `state.ghAuthenticated: false` |
| `statusline stores a snapshot` | `statusline.ts`, stdin `{"model":{"display_name":"M"},"rate_limits":{"five_hour":{"used_percentage":90,"resets_at":<now+3600>}}}` | stdout starts `M · 5h 90%`; snapshot file exists though its folder did not |
| `usage-gate waits` | `usage-gate.ts` after the above | exit 3; `action: "wait"` |
| `usage-gate unknown` | `usage-gate.ts`, no snapshot | exit 4 |
| `pr-gate merges` | `pr-gate.ts 7` | exit 0; `verdict: "merge"`; `openThreads: []` |
| `task-loop dry run` | `task-loop.ts --dry-run` | exit 0; stdout contains `would start Z1-A` |
| `task-loop runs a session` | `task-loop.ts --max-tasks 1` | exit 0; stdout contains `session ran` and `skipped [Z1-A]`; one `.log` file in `.claude/state/logs/` containing `session ran` |

- [ ] **Step 2: Run** the test command. Expected: Bun cases pass (current behaviour); Node cases FAIL.
- [ ] **Step 3: Add `package.json` and port the six scripts.** Update each usage comment to `node <skill>/scripts/…`.
- [ ] **Step 4: Run** the test command. Expected: all pass under both runtimes.
- [ ] **Step 5: Check** `grep -rnE "Bun\.|from \"bun\"" --include=*.ts . | grep -v test`. Expected: no output.
- [ ] **Step 6: Commit** `feat: run the scripts under node or bun`

---

### Task 4: Documentation and examples

**Files:**
- Modify: `SKILL.md:110,124`, `references/{git,flags,list,next}.md`, `scripts/README.md`, `assets/CONFIG.md`, `README.md:3,28,32`, `CONFIG.md.example`

- [ ] **Step 1: Edit**
  - Script commands become `node <script>`. "check that `bun` and the script exist" becomes "check that `node` (22.18 or later) or `bun` and the script exist; with only `bun`, use it in place of `node`".
  - `scripts/README.md`: requirements are Node 22.18+ or Bun; permission example `Bash(node .claude/skills/local-tasks/scripts/*)`; status line `node "$CLAUDE_PROJECT_DIR"/…`; say Bun users write `bun` in both; tests section gives the `NODE_BIN=… bun test` form and says tests need Bun.
  - `scripts/README.md` setup: state the supported front matter (flat keys, one-line lists).
  - `assets/CONFIG.md` and `CONFIG.md.example`: `npm run check`, `npm install` (keep `install_cmd: ""` in the asset, with `npm install` in its comment). Keep any other values already in `CONFIG.md.example`, such as `default_branch: master`.
  - `README.md`: "optional Node or Bun scripts", and the test count printed by `bun test` (without `NODE_BIN`).
- [ ] **Step 2: Check** `grep -rniE "\bbunx?\b" README.md CONFIG.md.example skills/local-tasks --include=*.md --include=*.example`. Expected: only lines that mention Bun as an alternative or for tests.
- [ ] **Step 3: Verify the example** `node -e 'import("./skills/local-tasks/scripts/lib/config.ts").then(async m => console.log(await m.loadConfig("CONFIG.md.example")))'` from the repo root. Expected: `checkCmd: "npm run check"`, `installCmd: "npm install"`.
- [ ] **Step 4: Run** the test command once more. Expected: all pass.
- [ ] **Step 5: Commit** `docs: describe node and bun usage of the scripts`
