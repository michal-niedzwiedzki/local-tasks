# Task body templates

Copy the template of the task's kind after the front matter. The heading line is `# <ID>: <Title>`.
Later subcommands add sections (never delete earlier ones; append or edit in place).

## work

```markdown
# Z12-PAYOUT-ACCT: Payout account verification

## Context
Links to CLAUDE.md, project docs, related tasks and the decision tasks this one depends on.

## Goal
One paragraph: what is true when this is done.

## Scope
Concrete: what is built.

## Rules
Constraints that apply (project rules, data protection, things not to touch).

## Done criteria
Verifiable: tests that must exist, the check command passes.

## Out of scope
What this task deliberately does not do.

## Open questions
Everything unknown. Empty when nothing blocks the specification.
```

Added later: `## Decisions` (from `discuss`, dated), `## Specification` (short summary and a link to
`spec.md`), `## Implementation plan` (short summary and a link to `plan.md`), `## Blocked` (what
failed, what was tried, what the user must decide).

## decision

```markdown
# Z7-FEE-MODEL: Who pays the platform fee?

## Question
The one decision that is needed, stated so that it can be answered.

## Why it matters
What waits on it (link the dependent tasks) and what is costly to reverse.

## Options
- **A. ...** consequences in one or two lines.
- **B. ...** consequences in one or two lines.

## Recommendation
The recommended option and the reason. The grilling starts from this.
```

Added by `discuss`: `## Proposed answers` (only from `--solo`, marked `[solo-proposed]`, never final)
and `## Decisions` (dated record: question, chosen option, reason). When the decision is final, set
`summary` to the decision in one sentence: the generated map shows it as "decisions so far".

## fog

```markdown
# Z9-MAIL-TRIAGE: Mail triage

## What is known
The question as far as it can be stated, and why it cannot be specified yet.

## Trigger
What would make it worth specifying (the same text as the `trigger` key, with detail).
```

A fog item has the front matter of the kind it will become (`decision`, or `work` with `type` and `model` optional) plus `status: fog` and `trigger`. On promotion to `new` the `trigger` key is removed, `type` and `model` are set if missing, and a line `Promoted from fog on <date>: <trigger>`
goes under `## Context`.

## map

```markdown
# Z3-PAYMENTS: Payments

## Destination
What "the way is clear" means for this effort: a spec to hand off, a decision to lock before
planning, or an in-place change. Name it first; it shapes every ticket.

## Notes
Facts and constraints shared by all tickets of this map. Add an instruction here to override the
default "plan, don't do" (for example when a ticket may start building).

## Out of scope
Work beyond the destination, ruled out for this effort. Never turned into tickets.
```

Decisions so far, open decisions, fog and the frontier are not written here: `list <map-id>` generates them from the tickets with `parent: <map-id>`.
