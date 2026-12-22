# next

Selection is read-only. Flags `--solo`, `--non-stop`, `--skip <ids>` and `--only <id>` (see `flags.md`). `--skip` is an internal list of ids this run already finished or failed on (passed by `impl`): never pick them. `--only <id>` restricts the selection to that task (passed by `scripts/task-loop.ts` so the session works on the task the loop picked): if it is not a candidate, report why and end. With `--non-stop`, first run the usage gate (`flags.md`).

1. Run the preflight without a task (`git.md`): selection must read an up-to-date default branch; repair or stop as it says.
2. Compute the selection. With `node` (or `bun`) and `scripts/task-next.ts` available, run it: it prints JSON with `candidates` (unblocked tasks in the order to take them, each with `next`), `blocked` (id and reason), `skip`, `fog` (fired, waiting, judgment) and `errors` (files it could not parse: fix their front matter first). Without it, compute by hand: open tasks are those with status `new`, `reviewed`, `specified` or `in_progress` (not fog, not maps, not archived); drop those with a `blocked` key or an unfinished dependency; started tasks (status `in_progress` or a branch `<type>/<id lowercased>` exists) come first with `next: resume`, then natural id order. The step for each: `new` review, `reviewed` discuss, `specified` impl, a `decision` always grill.
3. Take the first 3 candidates.

## Without `--solo`

4. For each proposal give: id, title, kind, status, model, the summary in one sentence, and the next step (`review` -> `review`, `discuss` -> `discuss` after answering the review, `impl` -> `impl`, `resume` -> `impl` continues its branch, `grill` -> `discuss` as a conversation with you). Recommend the first one.
5. Add one line listing blocked tasks and their reasons (or say nothing is blocked), and one line if fog triggers have fired (`fog` would promote them). If fewer than 3 tasks are unblocked, show only those; if none, say so and name the blockers.
6. Only with `--non-stop`: ask which proposal to start (`AskUserQuestion`) and run its next step(s) through to `impl` with the same flags.

## With `--solo`

4. Do not ask. Decision candidates need you, so never close them: if a decision among the first candidates has no `## Proposed answers`, prepare them (`discuss --solo`) so you can approve a batch later. Then take the first candidate that is not a decision and run the whole chain with the same flags, starting at its step: `review` -> `review` (which runs the solo discussion, `discuss`, `spec`), `discuss` -> solo discussion, `discuss`, `spec`, then `impl`; `impl` and `resume` -> `impl`. Tell the user in one or two lines which task was picked and why, and which decisions are waiting for them.
5. Nothing unblocked and no work left: report which tasks wait on the user (decisions, with their proposed answers), which are blocked and why, or that everything is done, and end the run. With `--non-stop` this is the normal end of continuous work.
6. If a task cannot be advanced (a `--solo` stop condition), block it on the default branch as `flags.md` says, add its id to the skip list, report it, and with `--non-stop` continue with the next candidate instead of ending.
