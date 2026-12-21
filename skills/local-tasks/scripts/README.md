# Optional scripts

The skill works without these. They make the mechanical parts deterministic and are what unattended runs need. Requirements: [Bun](https://bun.sh) (the scripts use `Bun.YAML`, `Bun.Glob` and `Bun.spawn`) and, for the GitHub ones, an authenticated `gh`.

Run everything from the repo root. Examples assume the skill is installed at `.claude/skills/local-tasks`.

| Script | What it does |
| --- | --- |
| `task-next.ts [--skip ids] [--only id]` | JSON: `candidates`, `blocked`, `fog` (fired / waiting / judgment), `errors` |
| `task-preflight.ts [--task id] [--step impl]` | JSON report of git state; exit 0 ok, 1 fix, 2 stop |
| `pr-gate.ts [pr]` | merge verdict of a PR; exit 0 merge, 1 fix, 2 wait, 3 merged, 4 closed |
| `usage-gate.ts [--threshold 80] [--wait]` | plan-usage gate for continuous runs; exit 0 go, 3 wait, 4 unknown |
| `statusline.ts` | Claude Code status line that stores the usage snapshot the gate reads |
| `task-loop.ts [--max-tasks 5] [--resume] [--dry-run]` | unattended runs, one fresh `claude -p` session per task |

## Setup

1. Settings come from `docs/tasks/CONFIG.md` (see `assets/CONFIG.md`).
2. Allow the scripts without prompts in `.claude/settings.json`:
   `"permissions": { "allow": ["Bash(bun .claude/skills/local-tasks/scripts/*)"] }`
3. For the usage gate, use the status line:
   `"statusLine": { "type": "command", "command": "bun \"$CLAUDE_PROJECT_DIR\"/.claude/skills/local-tasks/scripts/statusline.ts" }`
4. Add `.claude/state/` to `.gitignore` (loop state and logs).

## Tests

`bun test` in this folder (needs `@types/bun` only for type checking; add it where you keep the repo's dev dependencies, or run `bunx tsc --noEmit -p tsconfig.json` from a scratch copy).

## Extending

`lib/preflight.ts` only knows generic checks. Repo-specific ones (a database that must be running, git hooks) belong in a wrapper script of your own that calls `task-preflight.ts` and adds its checks, so skill updates do not overwrite them.
