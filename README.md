# local-tasks

A task tracker that is just a folder. Tasks, decisions, fog and maps are Markdown files with YAML front matter, one folder per task, committed with your code. Built as a skill for Claude Code, with optional Node or Bun scripts for deterministic checks and unattended runs.

- **Work, decision and map tasks.** Work goes through review, discuss, spec and impl. A decision is a question only you can answer, resolved by grilling, never implemented. A map ties an effort together.
- **Fog with triggers.** Things that cannot be specified yet are kept as fog, with a trigger that says what would make them worth specifying. Dropped work stays visible as `out-of-scope` with a reason.
- **Derived views.** What is ready, blocked, next and decided is computed on demand and never stored, so it cannot drift.
- **Ids** are `Z<n>-<ABBREV>` (for example `Z12-PAYOUT-ACCT`): `n` records creation order and siblings share it, the abbreviation keeps ids unique and readable.
- **Autonomy flags.** `--solo` decides without asking and leaves an audit trail; it never closes a decision. `--non-stop` runs continuously, ideally through `task-loop.ts`.

Subcommands: `init`, `create`, `map`, `list`, `fog`, `review`, `discuss`, `spec`, `impl`, `next`. Start with `skills/local-tasks/SKILL.md`.

## Install

Copy the skill folder into your repo:

```sh
git clone https://github.com/michal-niedzwiedzki/local-tasks /tmp/local-tasks
cp -r /tmp/local-tasks/skills/local-tasks .claude/skills/
```

or, with the skills CLI (same mechanism other skill repos use; not yet tried on this one):

```sh
npx skills add https://github.com/michal-niedzwiedzki/local-tasks --skill local-tasks
```

Then, in Claude Code, run `/local-tasks init` to set your check command and review gate, or copy [`CONFIG.md.example`](skills/local-tasks/assets/CONFIG.md.example) to `docs/tasks/CONFIG.md` and edit it by hand. After that, try `/local-tasks list`. The scripts need [Node](https://nodejs.org) 22.18 or later, or [Bun](https://bun.sh); see `skills/local-tasks/scripts/README.md` for permissions and status-line setup.

## Status

The scripts have 88 tests (`cd skills/local-tasks/scripts && bun test`) and were exercised against a fixture repo. The subcommand instructions have been checked for `create`; `map`, `discuss` and `impl` have not yet been run end to end. Treat it as a first version.

## Origin

Grew out of a task workflow built for a private project, with ideas from [Matt Pocock's wayfinder skill](https://www.skills.sh/mattpocock/skills/wayfinder) (maps, fog, grilling decisions) and from file-based trackers such as dots and Backlog.md.
