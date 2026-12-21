# review

Flags `--solo` and `--non-stop`: see `flags.md`. With `--solo`, after the review run the solo discussion (`flags.md`), then `discuss --solo`, then continue to `spec --solo`. With `--non-stop`, run the usage gate first.

Input: a work task id (or the task from the conversation). For a `decision` task the review is a quick check that the question is answerable and the options are real; it does not change its status.

Delegate the review to a subagent (the Agent tool; the default model, or the heavy one when the task is marked `model: opus`) so it is independent of the conversation. Give it the task folder, `CLAUDE.md` or `AGENTS.md`, the project docs the task touches, and the files of its dependencies. It must not edit files. If no subagent tool is available, review in a fresh pass and say so.

The review answers: is the task specified well enough to be implemented without guessing? Check for contradictions with the project docs, undecided points leaking into scope, missing acceptance criteria, unclear boundaries, wrong or missing `depends_on`, and hidden consequences (cost, data protection, migrations, lock-in). Also look for questions only the user can answer: those should become `decision` tasks.

Output to the user, in this order:

1. **Summary**: 3 to 5 sentences and a verdict line: `Verdict: ready` / `needs answers` / `needs rework`.
2. **Open questions**: a numbered list. For each, give your recommended solution. When several solutions are equivalent, list them as options **A**, **B**, ... with one line of consequences each and mark the recommended one.
3. **Notes** (optional): smaller remarks, one line each.

Do not modify the task body; answers are recorded later with `discuss`. The only change allowed is `status`: after the review ran, if the status is `new`, set it to `reviewed` (do it yourself, not the subagent); leave any other status alone. Commit (`docs(<id>): review`) and push.
