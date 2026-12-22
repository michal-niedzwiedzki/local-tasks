# list

Read-only: writes no files and makes no commits. Use it to answer "what is open, what is next, what are we waiting for, what did we decide".

Input: nothing (whole repo), a map id (one map), or `--all` (include archived tasks).

1. Read the front matter of every `docs/tasks/*/task.md` (and `archive/` for `--all` or a map's decisions). If `node` (or `bun`) and `scripts/task-next.ts` are available, run it: it prints the frontier, blocked tasks and the fog review as JSON. Otherwise compute them by hand with the rules in SKILL.md (ready and blocked are derived).
2. Present, in this order, skipping empty sections:
   - **Frontier**: open unblocked tasks in natural id order, started ones first. Per task: id, title, kind, status and the next step (`review`, `discuss`, `impl`, `resume`, `grill`). Grilling candidates are marked as needing the user.
   - **In progress**: tasks that have a branch.
   - **Blocked**: id and the reason (unfinished dependency, dropped dependency, `blocked` key).
   - **Fog**: id, title and trigger; mark triggers that have fired.
   - **Maps**: per map, the destination in one line, then **decisions so far** (closed decision tickets under that map, one line each: the `summary`, linked to the ticket), **open decisions**, and its fog.
   - **Recently done** (only with `--all`): newest archived tasks.
3. For one map, show only that map's section in full. Keep it scannable: a table or compact list, one line per task.

The map has no stored index: if something looks missing, the ticket's `parent` or `status` is wrong, so fix the ticket.
