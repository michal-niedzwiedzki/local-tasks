---
# Copy to docs/tasks/CONFIG.md and keep only what you need. Every key is optional.
default_branch: main            # default: detected from origin/HEAD, else "main"
check_cmd: "bun run check"      # run before finishing a change; empty = find the project's own check
install_cmd: ""                 # run after pulling new commits, e.g. "bun install"
review_gate: none               # none | coderabbit (what the merge gate waits for)
required_checks: []             # CI checks the merge gate waits for, e.g. [check]
---

# Task settings

Read by the `local-tasks` skill and its scripts. Notes for humans can go below the front matter.
