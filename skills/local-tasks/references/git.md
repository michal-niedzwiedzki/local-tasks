# Git: preflight, commits, branches, merge gate

Task state must be visible on the default branch, because `next`, `list` and every later session read it from there.

## Preflight

Run before every subcommand. With `node` (or `bun`) and the scripts available: `node <skill>/scripts/task-preflight.ts [--task <id>] [--step impl]` (planning steps expect the default branch; `--step impl` expects the task branch when it exists, otherwise the default branch). It fetches origin and prints JSON; exit 0 go on, 1 fix every problem with `severity: "fix"` as its `hint` says and run it again (at most two repair rounds), 2 stop.

Without the script, check by hand and fix in the same spirit:
- `git fetch origin` works and `gh auth status` works (skip the latter when `gh` is not installed and the step needs no GitHub).
- No tracked file is modified outside the task. Leftover files of the task itself: commit them on the current branch and push. Unrelated untracked files are ignored: commit only the task folder with an explicit `git add <folder>`, never `git add -A`.
- The default branch matches origin. Compare without relying on an upstream: `git rev-list --left-right --count <default>...origin/<default>` prints "ahead behind". Ahead only: push it; behind only: `git pull --ff-only`, then `install_cmd`; both: diverged, stop.
- You are on the expected branch, and a task branch is not behind or diverged from its origin counterpart.

Never discard, stash or reset changes you did not make; never force-push. A problem you cannot repair, or two rounds that did not help, is a stop (a `--solo` stop condition, see `flags.md`).

## Commits

- Planning steps (`create`, `map`, `review`, `discuss`, `fog`, `spec`) work on the default branch: commit only the files of the task (the task folder) and push at the end of the step. Messages: `docs(<id lowercased>): <what>` (`add task`, `review`, `record decisions`, `add specification`, `decide`, `promote from fog`, `hand off`). One creation event is one commit, even when it creates several tasks (siblings, a map with its tickets): scope is the first id in natural order, and the body lists the others. Exception: a task created during `impl` is committed on the task branch and named in the PR description.
- Implementation works on the task branch `<type>/<id lowercased>` (see `impl.md`); commit scope is the lowercased id.
- Finished and dropped tasks move whole to `docs/tasks/archive/<id>/` with `git mv`, in the same commit that sets their final status.
- Respect the repo's hooks and formatter; never `--no-verify`.

## Merge gate

When the repo has branch protection, rely on it. When it does not (or you do not trust it), `scripts/pr-gate.ts` checks the conditions itself, reading `review_gate` and `required_checks` from `docs/tasks/CONFIG.md`: PR open and not a draft, mergeable, every check green, the required checks reported, and no unresolved review thread (with `review_gate: coderabbit`: the bot has reported on the head commit, or a grace period passed for a commit it skipped, and no thread where the bot spoke last is unresolved). Exit 0 merge, 1 fix, 2 wait, 3 already merged, 4 closed. Never merge without a pass.
