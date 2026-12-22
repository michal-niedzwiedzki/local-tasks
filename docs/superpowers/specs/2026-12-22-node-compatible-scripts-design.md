# Node-compatible scripts

## Intent

The skill's scripts require Bun, but most users have Node and npm. The same scripts should run
under real Node and under Bun, including Bun's `node` stand-in.

**Non-goals:** no runtime config option, no build step, no dependencies for users, no change in
what any script does. **Anti-goal:** separate Bun and Node code paths.

## Approaches

1. **Port to Node APIs (picked).** One code path that Bun also runs.
2. **Shim over Bun and Node.** Smaller edits, but two behaviours to keep working.
3. **`runtime:` config option.** Does nothing alone, since the scripts still call Bun APIs.

## Design

- Minimum Node 22.18, which runs `.ts` files directly.
- Add `scripts/package.json` with `{"type": "module"}`, so a host project's CommonJS setting
  does not break the scripts.
- Replace Bun APIs:

  | Bun | Replacement |
  |---|---|
  | `$`, `Bun.spawn` | `node:child_process` |
  | `Bun.file`, `Bun.write` | `node:fs/promises` |
  | `Bun.Glob` | `readdirSync` |
  | `Bun.sleep` | `node:timers/promises` |
  | `Bun.stdin` | `process.stdin` |
  | `import.meta.dir` | `import.meta.dirname` |
  | `Bun.YAML` | `lib/front-matter.ts` |

- Where a script starts another script, use `process.execPath`, so it stays on the same runtime.
- `lib/front-matter.ts` parses only what the skill writes: flat `key: value` lines, quoted or
  bare strings, one-line `[lists]`, and comments. Anything else (nesting, block lists,
  multi-line strings) is an error naming the line, never a silent misread.
- Docs (`SKILL.md`, `references/`, both READMEs) say `node <script>`. The permission and
  status-line examples change to match. `CONFIG.md.example` and `assets/CONFIG.md` use `npm`
  commands.

## Verification

- Unit tests stay on `bun test`; add tests for the front-matter parser.
- Run each script against a fixture repo under both real Node and Bun and compare the output.
- Real Node on the minimum version is not covered unless it is installed for the test.

## Left to the builder

Function names, error wording and how the process helpers are shared.
