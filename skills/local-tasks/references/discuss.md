# discuss

Flags `--solo` and `--non-stop`: see `flags.md`. Input: a task id (or the task from the conversation). The kind decides which half applies.

## A work task: record what was agreed

Typically the answers to a `review`.

1. Add or extend `## Decisions` with dated entries (`YYYY-MM-DD`): the question, the chosen option, the reason in one line.
2. Remove resolved items from `## Open questions`; add new ones that surfaced. A question only the user can answer, and that other tasks depend on, becomes a `decision` ticket (`create`), and this task gets it in `depends_on`.
3. Adjust `## Scope`, `## Rules`, `## Done criteria`, `## Out of scope` and the front matter (`summary`, `depends_on`, `model`, `type`) where decisions change them. Recompute `status` only when the task is already `specified` (new open questions or a stale spec move it back, see SKILL.md); a `new` task becomes `reviewed` only through `review`. Never set `in_progress` or `done`.
4. If a decision contradicts or extends the project docs, say so and ask whether to update them too; never update them silently (with `--solo`: leave them unchanged and create a `decision` ticket for the conflict).
5. Commit (`docs(<id>): record decisions`) and push; summarise the diff in a few lines. Suggest `review` again after big changes, or `spec` when no open questions remain. With `--solo`, continue to `spec --solo` when none remain.

## A decision task: grill

The ticket exists to extract the user's judgment, so the conversation is the work.

1. Read the ticket, its parent map (destination and notes) and the tasks that wait on it. If it has `## Proposed answers` (from a `--solo` run), start from those: present them for confirmation, one question at a time or batched, instead of asking from scratch.
2. Grill: ask the question with the options and your recommendation, recommended option first (use `AskUserQuestion` for up to four questions per call; free text when the answer is open). Challenge answers that contradict the project docs or earlier decisions, state the consequences of each option, and follow the thread when an answer raises a new question. Stop when the decision can be stated in one sentence.
3. Record: write `## Decisions` (dated: question, chosen option, reason). Set `summary` to the decision in one sentence (the generated map shows it). Set `status: done` and move the folder to `archive/`, in one commit (`docs(<id>): decide`). If the user did not finish, keep `status: new`, record what was settled, and leave the rest under `## Question`.
4. Follow the consequences: new tickets the answer surfaced (`create`), fog to promote or `out-of-scope` entries to add, tasks that waited on this one (their blocker is now gone; mention which are unblocked). Inside a map, `map.md` step 4 applies.
5. With `--solo`: never close the ticket. Write `## Proposed answers` with the recommended option and reason per question, each marked `[solo-proposed]`, leave `status` alone, and say which tasks stay blocked until the user confirms. This lets the user approve a batch of decisions in one sitting.
