# Optional scripts

The skill works without these. They make the mechanical parts deterministic and are what unattended runs need. Requirements: [Node](https://nodejs.org) 22.18 or later, or [Bun](https://bun.sh), and, for the GitHub ones, an authenticated `gh`.

Run everything from the repo root with `node` (with only Bun, write `bun` wherever these examples say `node`). Examples assume the skill is installed at `.claude/skills/local-tasks`.

| Script | What it does |
| --- | --- |
| `task-next.ts [--skip ids] [--only id]` | JSON: `candidates`, `blocked`, `fog` (fired / waiting / judgment), `errors` |
| `task-preflight.ts [--task id] [--step impl]` | JSON report of git state; exit 0 ok, 1 fix, 2 stop |
| `pr-gate.ts [pr]` | merge verdict of a PR; exit 0 merge, 1 fix, 2 wait, 3 merged, 4 closed |
| `usage-gate.ts [--threshold 80] [--wait]` | plan-usage gate for continuous runs; exit 0 go, 3 wait, 4 unknown |
| `statusline.ts` | Claude Code status line that stores the usage snapshot the gate reads |
| `task-loop.ts [--max-tasks 5] [--resume] [--dry-run]` | unattended runs, one fresh `claude -p` session per task |

## Setup

1. Settings come from `docs/tasks/CONFIG.md` (see `assets/CONFIG.md.example`). Its front matter, and that of task files, supports flat `key: value` lines, quoted or bare strings, one-line `[lists]` and comments; nesting and block lists are errors.
2. Allow the scripts without prompts in `.claude/settings.json`:
   `"permissions": { "allow": ["Bash(node .claude/skills/local-tasks/scripts/*)"] }`
3. For the usage gate, use the status line:
   `"statusLine": { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR\"/.claude/skills/local-tasks/scripts/statusline.ts" }`
4. Add `.claude/state/` to `.gitignore` (loop state and logs).

## Tests

The tests need Bun: `bun test` in this folder. To also run the scripts under real Node, use `NODE_BIN=/path/to/node bun test`. Type checking needs `@types/bun`: add it where you keep the repo's dev dependencies, or run `bunx tsc --noEmit -p tsconfig.json` from a scratch copy.

## Extending

`lib/preflight.ts` only knows generic checks. Repo-specific ones (a database that must be running, git hooks) belong in a wrapper script of your own that calls `task-preflight.ts` and adds its checks, so skill updates do not overwrite them.
