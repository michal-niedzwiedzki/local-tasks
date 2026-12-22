# `/local-tasks init`

**Status:** approved.

**Intent:** set up `docs/tasks/CONFIG.md` by answering questions instead of copying and editing a file.

**Non-goals:** no new script, no new settings, no change to how settings are read. **Anti-goal:**
writing the example's sample values (such as `master` or `coderabbit`) as if they were the user's.

**Constraint:** installing copies only `skills/local-tasks/`, so the template is
`assets/CONFIG.md.example`. It replaces both the root example and `assets/CONFIG.md`.

**Approaches**

1. **Instruction file `references/init.md` (picked).** Claude detects, asks and writes. Works
   where the skill works.
2. **Interactive script.** Works outside Claude Code, but needs a terminal to type into and is
   more code to maintain.

**Behaviour**

- Detect the default branch, package manager, check script and CI check names.
- Ask about all five settings, with the detected value recommended.
- Write the file from the example, keeping its comments, then commit and push it to the default
  branch.
- An existing file supplies the recommended answers and is not changed without confirmation.
- `--solo` asks nothing, writes what it detected with `review_gate: none`, and never overwrites.

**Left to the builder:** wording of the questions and the instructions.
