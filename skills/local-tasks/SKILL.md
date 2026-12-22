---
name: local-tasks
description: Local, file-based task tracking and wayfinding for a git repo. Tasks, decision tickets, fog (not yet specifiable) and maps live as Markdown with YAML front matter in docs/tasks/, one folder per task. Use whenever the user wants to track, plan, discuss, specify or implement work in a repository, mentions a task id such as Z12-PAYOUT-ACCT, says backlog, todo, ticket, "what's next", "open questions", "chart/map this effort", "park this for later", or invokes /local-tasks (init, create, map, list, fog, review, discuss, spec, impl, next). Use it even when the user never says "task" but is trying to keep track of growing work, decisions still to be made, or things deliberately postponed.
---

# Local tasks

A task tracker that is just a folder: Markdown files with YAML front matter, committed with the code. It keeps a growing project from losing sight of things, and it adds a small wayfinding layer: decisions that must be made are tickets, things that cannot be specified yet are fog with a trigger, and a map ties an effort together.

Files are the source of truth because every agent, worktree and human can read them with no service in between. Everything that can be derived (what is ready, what is blocked, the list of decisions so far) is computed on demand and never stored, so it cannot drift.

## How to use it

`/local-tasks <subcommand> [arguments] [--solo] [--non-stop]`. The first word picks the subcommand; read its reference file before doing anything else. With no subcommand, run `list`. When the user speaks naturally ("what's next?", "park this", "let's decide Z7-FEE-MODEL"), pick the matching subcommand yourself.

| Subcommand | Reference | Purpose |
| --- | --- | --- |
| `init` | `references/init.md` | ask about the settings and write `docs/tasks/CONFIG.md` |
| `create` | `references/create.md` | create a task (work, decision or fog) from the conversation |
| `map` | `references/map.md` | chart an effort, work through its decisions, hand off |
| `list` | `references/list.md` | generated overview: frontier, blocked, fog, maps, decisions so far |
| `fog` | `references/fog.md` | check fog triggers, promote what is ready to be specified |
| `review` | `references/review.md` | independent check that a work task is specified well enough |
| `discuss` | `references/discuss.md` | record decisions in a work task, or grill a decision task |
| `spec` | `references/spec.md` | write the implementation-ready specification |
| `impl` | `references/impl.md` | plan, build, open a PR, iterate until merged, archive |
| `next` | `references/next.md` | propose (or with `--solo` start) the next tasks |

Shared references, read when they apply: `references/git.md` (preflight, commits, branches, merge gate), `references/flags.md` (`--solo`, `--non-stop`; read it whenever a flag is present), `assets/templates.md` (task bodies), `assets/CONFIG.md.example` (repo settings template).

## Layout and ids

```
docs/tasks/
  CONFIG.md                  repo settings (optional, see below)
  Z12-PAYOUT-ACCT/           one folder per open task
    task.md                  front matter + body
    spec.md                  written by `spec`
    plan.md                  written by `impl`
  archive/
    Z3-DATA-MODEL/           finished (done) or dropped (out-of-scope) tasks, moved here whole
```

Id format `Z<n>-<ABBREV>`:

- `n` is a positive integer without zero padding. It records creation order, and tasks created together share one `n` (siblings with no preferred order). Allocation rule: one creation event takes the highest `n` found in `docs/tasks/` and `docs/tasks/archive/`, plus one, and every task that event creates uses it. If two agents pick the same `n` concurrently, nothing breaks: they simply become siblings.
- `ABBREV` is 2 to 4 uppercase words (A-Z, 0-9) joined by hyphens, at most 24 characters, naming the task (`PAYOUT-ACCT`). It must be unique across open and archived tasks, whatever `n` is; on a clash choose a different abbreviation.
- An id never changes. Renaming a task changes its `title` only. Never renumber.
- Natural order is by `n` as a number (`Z2` before `Z10`), then by abbreviation. `ls` sorts wrongly, so sort yourself or use the script.
- Branch: `<type>/<id lowercased>` (`feat/z12-payout-acct`). Commit scope: the lowercased id (`feat(z12-payout-acct): ...`).

## Front matter

```yaml
---
id: Z12-PAYOUT-ACCT
title: "Payout account verification"      # quote every free-text value; titles often contain ": "
kind: work                                # work (default) | decision | map
type: feat                                # work only: feat, fix, chore, docs, refactor, test, perf, ci (optional while fog)
summary: "One or two sentences."
status: new                               # see Statuses
parent: Z3-PAYMENTS                       # optional: the map this task belongs to
depends_on: []                            # ids that must be done first
model: sonnet                             # work only: sonnet by default, opus for heavy tasks
effective_model: sonnet -> opus           # optional, written by impl: what actually built it
trigger: "Z5-ORG-MODEL done"              # fog only: what makes it worth specifying
reason: "not needed for v1"               # out-of-scope only: why it was dropped
blocked: "needs a user decision: ..."     # optional: must not be picked automatically
---
```

Add optional keys the moment they have a value, never earlier. Key order is free. `spec` and `plan` have no keys: the files `spec.md` and `plan.md` in the folder are the record. A `claim` key is reserved for a future lease (agent, worktree, expiry); ignore it if present. Lists use `[a, b]` form. The front matter must be valid YAML, limited to one `key: value` per line (no block lists, multi-line values or nesting); a malformed one makes the task invisible to the scripts.

## Kinds

- **work**: something to build. Goes through review, discuss, spec and impl.
- **decision**: a question only the user can answer. Resolved by grilling (`discuss`), never implemented. Its answer is the deliverable. Work tasks that depend on the answer wait for it.
- **map**: container for an effort. Holds the destination, notes and what is ruled out; its tickets point at it with `parent`. See `references/map.md`.

## Statuses

| Status | Meaning | Set by |
| --- | --- | --- |
| `fog` | A real unknown that cannot be stated precisely yet. Has a `trigger` and the `kind` it will have once promoted. Never picked up. | `create`, `map`, `discuss` |
| `new` | Created, not reviewed. Do not implement. | `create`, `fog` (promotion) |
| `reviewed` | `review` ran; open questions may remain. | `review`, only from `new` |
| `specified` | `spec.md` written, no blocking open questions. | `spec` |
| `in_progress` | Implementation under way on its branch (master still shows `specified`). | `impl` |
| `done` | Built and merged, or (decision) answered. Folder moved to `archive/`. | `impl`, `discuss` |
| `out-of-scope` | Dropped on purpose, with a `reason`. Folder moved to `archive/`. | `discuss`, `map`, `fog` |

Moves are forward-only, with these exceptions: `fog` to `new` when the trigger fires; a substantial change to a `specified` task recomputes it (no spec or blocking open questions: back to `reviewed`); anything to `out-of-scope` by the user's decision. A finished task is never reopened: create a new task that `depends_on` it, so history stays intact. Whoever changes `status` edits nothing else in the front matter by accident.

Decisions go `new` to `done`; they skip review, spec and impl. Maps go `new` (being charted), `in_progress` (being worked through), `done` (route clear and handed off).

**Derived, never stored.** `ready` = a work task that is `specified` with every `depends_on` done and no `blocked` key. `blocked` = has a `blocked` key or an unfinished dependency. A dependency that was dropped (`out-of-scope`) blocks its dependents with a clear reason: the user decides what to do. The frontier is every open, unblocked task that is not fog or a map.

`blocked: "<reason>"` marks a task that must not be picked automatically: a stop condition of `--solo`, or a problem that needs the user. Prefer a `decision` task over a `blocked` string whenever the problem is a question the user can answer: the dependency then explains itself and shows up in the frontier. Only the user removes `blocked`.

## Fog and triggers

Fog is the honest place for "we know there is something here, but cannot say what yet". It beats a vague ticket (which gets implemented wrongly) and beats a forgotten note (which is lost). A fog item records the question as far as it is known and a `trigger`:

- machine-checkable: only task ids, `"Z5-ORG-MODEL done"` or `"Z5-ORG, Z7-PAY"`. It fires when all of them are done.
- judgment: free text such as `"when a customer on Microsoft 365 asks"`. `fog` evaluates it against what the repo and the decisions show and asks the user.

Dropped work stays visible as `out-of-scope` with a reason, so nobody proposes it again without knowing why it was dropped.

## Settings

`docs/tasks/CONFIG.md` front matter holds repo-specific settings; every key is optional (template in `assets/CONFIG.md.example`): `default_branch` (default: from origin/HEAD, else `main`), `check_cmd` (the command to run before finishing, for example `npm run check`; if empty, find the project's own check), `install_cmd` (after pulling), `review_gate` (`none` or `coderabbit`), `required_checks` (CI checks the merge gate waits for). Read it at the start of every subcommand. `init` creates it.

## Rules for every subcommand

1. Run the preflight first (`references/git.md`) and repair or stop as it says.
2. Read `CLAUDE.md` or `AGENTS.md` if the repo has one, and the project docs the task touches. If a task or request contradicts a documented decision, ask whether that is intended and state the consequences before writing (with `--solo`: see `references/flags.md`).
3. Open questions the project docs list as undecided are not coded blindly: they go to `## Open questions`, or become a `decision` task.
4. Suggest better solutions when you see them, and raise doubts about wide or undiscussed consequences.
5. A subcommand does only its own step. `create`, `review`, `discuss` and `spec` never start implementing.
6. Never end a subcommand with uncommitted changes: commit and push what the step produced (`references/git.md`).
7. Content language: write task files in the language the user is working in; file names, ids, front matter keys, branch names, commit messages and code stay in English.

## Optional scripts

`scripts/` holds TypeScript scripts that make the mechanical parts deterministic: `task-next.ts` (frontier, blocked, fog review as JSON), `task-preflight.ts`, `pr-gate.ts` (merge verdict), `usage-gate.ts` and `statusline.ts` (plan usage), `task-loop.ts` (unattended runs). They are accelerators, not requirements. Before using one, check that `node` (22.18 or later) or `bun` and the script exist (with only `bun`, use it in place of `node`); if not, follow the same step by hand as the reference describes. Run them from the repo root: `node .claude/skills/local-tasks/scripts/<name>.ts` (adjust the path to where the skill is installed). See `scripts/README.md`.

## Weaker implementer

The agent that implements a task may run on a weaker model than the one that wrote the spec and plan. Authors of specs and plans therefore write for a literal-minded reader: exact file paths, names and signatures, exact values and error messages, the test to write first and its expected failure, and an explicit "do not" list per unit (no extra abstractions, no files outside the list, no dependencies not named, no touching undecided points). Anything the author decided must be written down; anything left open will be guessed.
