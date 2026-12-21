# spec

Flags `--solo` and `--non-stop`: see `flags.md`. With `--solo`, resolve open questions yourself (recommended option, otherwise the most conservative), record them under `## Decisions` with the `[solo]` prefix, and split what does not fit into new tasks with `create --solo`. With `--non-stop`, run the usage gate first.

Input: a work task id.

Precondition: `## Open questions` is empty, or the user explicitly accepts proceeding with listed assumptions. Otherwise stop and suggest `review` / `discuss` (with `--solo`: resolve them as above instead of stopping).

Write `spec.md` in the task folder (replace it in place on a re-run) and put a short summary and a link under `## Specification` in `task.md`. The spec is implementation-ready and contains no code beyond signatures and SQL or schema sketches:

- behaviour and states, step by step, with edge cases and error cases,
- data: tables, columns, schemas, API routes and payloads,
- UI: screens and states (no visual design unless asked),
- security and data-protection notes, logging rules,
- test plan: what is tested at which level, following the project's testing rules,
- explicit non-goals.

The implementer may be a weaker model than you (see "Weaker implementer" in SKILL.md). Give exact file paths and names to create or change, signatures, error codes and messages, concrete values (limits, defaults, enums) instead of "reasonable", the order in which the pieces must be built, and a "Do not" list (extra features, new dependencies, files outside the listed ones, undecided points). Resolve every ambiguity yourself or move it to `## Open questions`; never leave a choice "to the implementer".

Heavy tasks (`model: opus`) are specified with the heavy model (spawn a subagent for it); all others with the default one.

Set `status: specified`. Whether the task is `ready` is derived: say which dependencies are still open, if any. Format the files, commit both (`docs(<id>): add specification`) and push; summarise the spec in a few lines and suggest `impl` only when the task is ready.
