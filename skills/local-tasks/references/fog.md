# fog

Reviews the fog: items that cannot be specified yet, each with a trigger saying what would change that. Flags `--solo` and `--non-stop`: see `flags.md`.

1. Collect every task with `status: fog`. If `scripts/task-next.ts` is available, its `fog` block already sorts them into `fired`, `waiting` and `judgment`; otherwise parse the triggers by hand: a trigger made only of task ids is machine-checkable (fired when all of them are `done`); anything else is judgment.
2. Machine triggers that fired: propose promotion. Judgment triggers: look at the repo, the finished tasks and recorded decisions for evidence that the condition now holds, and say what you found for each, with the file or task as evidence. Do not promote on a hunch.
3. Ask the user, per item: promote, keep waiting (optionally with a new trigger), or drop (`out-of-scope`, with a reason). With `--solo`, promote only machine-fired triggers; report judgment ones without changing them.
4. Promote means: `status: new`, remove the `trigger` key, add `Promoted from fog on <date>: <trigger>` under `## Context`, and fill in what is now known so the task can be reviewed. Drop means: `status: out-of-scope`, add `reason`, move the folder to `archive/`.
5. Commit and push (`docs(<id>): promote from fog` or `docs(<id>): drop`). Report what changed and what is still waiting.
