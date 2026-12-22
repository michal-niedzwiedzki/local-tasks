# init

Creates or updates `docs/tasks/CONFIG.md` by asking about the settings.

Flags: `--non-stop` does nothing here. With `--solo` ask nothing: use the detected values with `review_gate: none`, and if `docs/tasks/CONFIG.md` already exists, say so and stop without changing it.

**Preflight.** `init` must work before the repo is set up, so these do not stop it: `no-remote`, `fetch`, `gh-auth`, a `CONFIG.md:` error (that is what `init` repairs), and `wrong-branch` when the default branch is not configured yet. Without `origin`, commit locally, skip the push and say so. Still stop on unrelated modified files or a diverged branch.

1. **Existing file.** If `docs/tasks/CONFIG.md` exists, read it: its values are the recommended answers. Change only the values that differ, in place: keep its comments, unknown keys and the text below the front matter. Before writing, show what would change and ask; if nothing differs, stop without a commit.
2. **Detect.** Skip any value that cannot be detected (no `origin`, no `gh`); still ask about it.
   - `default_branch`: `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/`; else `main` or `master`, whichever exists.
   - Package manager, by lockfile: `bun.lock` or `bun.lockb` is `bun`, `pnpm-lock.yaml` is `pnpm`, `yarn.lock` is `yarn`, otherwise `npm` if `package.json` exists.
   - `check_cmd`: the `check` script, else `test`, as `<pm> run <script>`; ignore npm's placeholder `test` script ("no test specified"), and use `""` when neither exists. Without `package.json`, the command CI runs, else `""`. Never invent a package manager command.
   - `install_cmd`: `<pm> install`. Without `package.json`, `""`.
   - `required_checks`: only checks that report on pull requests, because the merge gate waits for each one forever. Take the names from a recent merged PR: `gh pr list --state merged --limit 1 --json statusCheckRollup`, without duplicates and without checks that only some paths trigger. If there is none or it fails, `[]`.
   - `review_gate`: `coderabbit` if the repo has `.coderabbit.yaml`, else `none`.
3. **Ask** about all five settings with `AskUserQuestion` (at most four questions per call, so two calls), the detected value first and marked "(Recommended)". `required_checks` is multi-select over the detected names, plus "none"; if there are more names than options allowed, offer "all" or "none" and let the user type a subset. Without that tool, ask in one message.
4. **Write** a new `docs/tasks/CONFIG.md` (create the folder) from `assets/CONFIG.md.example`; an existing one is edited as in step 1. Replace every value with the answer: the example's values are samples, never defaults. Keep its comments, but replace the lines "Example settings..." and "Copy to..." with "Settings for the local-tasks skill."
   Format: one `key: value` per line; strings in double quotes, empty as `""`; lists on one line with each name quoted (`["test (ubuntu, 22)"]`), since names may contain `,`, `:` or `#`.
5. **Validate.** With the scripts available, run `node <skill>/scripts/task-preflight.ts` (it loads the config): only a `CONFIG.md:` error on stderr matters here: fix the value and run it again. If it prints a JSON report, the file loaded; its `dirty` entry for this file is expected, and a `wrong-branch` for a `default_branch` that does not exist means ask for that value again, not create the branch. Without them, check the format above by eye.
6. **Commit** only that file on the default branch, `docs(tasks): add settings` (`update settings` if it existed), and push (see `git.md`). Report the values written.
