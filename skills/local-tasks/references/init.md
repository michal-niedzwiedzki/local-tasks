# init

Creates or updates `docs/tasks/CONFIG.md` by asking about the settings.

Flags: `--non-stop` does nothing here. With `--solo` ask nothing: use the detected values with `review_gate: none`, and if `docs/tasks/CONFIG.md` already exists, say so and stop without changing it.

1. **Existing file.** If `docs/tasks/CONFIG.md` exists, read it: its values are the recommended answers. Keep its unknown keys and the text below the front matter. Show what would change and ask before writing.
2. **Detect.** Skip any value that cannot be detected (no `origin`, no `gh`); still ask about it.
   - `default_branch`: `git symbolic-ref --short refs/remotes/origin/HEAD` without `origin/`; else `main` or `master`, whichever exists.
   - Package manager, by lockfile: `bun.lock` or `bun.lockb` is `bun`, `pnpm-lock.yaml` is `pnpm`, `yarn.lock` is `yarn`, otherwise `npm` if `package.json` exists.
   - `check_cmd`: the `check` script, else `test`, as `<pm> run <script>`. Without `package.json`, the command CI runs, else `""`. Never invent a package manager command.
   - `install_cmd`: `<pm> install`. Without `package.json`, `""`.
   - `required_checks`: `gh api "repos/{owner}/{repo}/commits/<default_branch>/check-runs" --jq '.check_runs[].name'`; if it fails, `[]`.
   - `review_gate`: `coderabbit` if the repo has `.coderabbit.yaml`, else `none`.
3. **Ask** about all five settings with `AskUserQuestion` (at most four questions per call, so two calls), the detected value first and marked "(Recommended)". `required_checks` is multi-select over the detected names, plus "none". Without that tool, ask in one message.
4. **Write** `docs/tasks/CONFIG.md` (create the folder) from `assets/CONFIG.md.example`. Replace every value with the answer: the example's values are samples, never defaults. Keep its comments, but replace the lines "Example settings..." and "Copy to..." with "Settings for the local-tasks skill."
   Format: one `key: value` per line; strings in double quotes, empty as `""`; lists on one line with each name quoted (`["test (ubuntu, 22)"]`), since names may contain `,`, `:` or `#`.
5. **Validate.** With the scripts available, run `node <skill>/scripts/task-preflight.ts` (it loads the config): a `CONFIG.md:` error means fix the value and run it again. Without them, check the format above by eye.
6. **Commit** only that file on the default branch, `docs(tasks): add settings` (`update settings` if it existed), and push (see `git.md`). Report the values written.
