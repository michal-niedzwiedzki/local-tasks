// Runs each entry script against a temporary repo with fake `gh` and `claude`, under Bun and,
// when NODE_BIN is set, under real Node.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const runtimes = [process.execPath, ...(process.env.NODE_BIN ? [process.env.NODE_BIN] : [])];
const git = Bun.which("git")!;

const FAKE_GH = `#!/bin/sh
case "$1 $2" in
  "auth status") exit 0 ;;
  "pr view") echo '{"number":7,"state":"OPEN","isDraft":false,"mergeable":"MERGEABLE","headRefOid":"abc","commits":[{"committedDate":"2026-01-01T00:00:00Z","oid":"abc"}],"reviews":[],"statusCheckRollup":[{"__typename":"CheckRun","name":"check","status":"COMPLETED","conclusion":"SUCCESS"}]}' ;;
  "repo view") echo '{"owner":{"login":"o"},"name":"r"}' ;;
  "api graphql") echo '{"data":{"repository":{"pullRequest":{"reviewThreads":{"pageInfo":{"hasNextPage":false},"nodes":[]}}}}}' ;;
  *) exit 1 ;;
esac
`;

let tmp: string;
let repo: string;
let snapshot: string;

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "lt-entry-"));
  repo = join(tmp, "repo");
  snapshot = join(tmp, "usage/usage.json");
  const sh = (cwd: string, ...args: string[]) => {
    const r = spawnSync(git, args, { cwd, env: env() });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  };
  mkdirSync(repo);
  sh(tmp, "init", "--quiet", "--bare", "-b", "main", "origin.git");
  sh(repo, "init", "--quiet", "-b", "main");
  sh(repo, "remote", "add", "origin", join(tmp, "origin.git"));
  write(join(repo, "package.json"), `{"type": "commonjs"}\n`);
  write(join(repo, ".gitignore"), ".claude/state/\nbin/\n");
  write(
    join(repo, "docs/tasks/Z1-A/task.md"),
    `---\nid: Z1-A\ntitle: "A: first"\ntype: chore\nstatus: specified\n---\n`,
  );
  cpSync(import.meta.dir, join(repo, ".claude/skills/local-tasks/scripts"), {
    recursive: true,
    filter: (src) => !src.endsWith(".test.ts") && !src.endsWith("node_modules"),
  });
  for (const [name, body] of [["gh", FAKE_GH], ["claude", "#!/bin/sh\necho session ran\n"]] as const) {
    write(join(repo, "bin", name), body);
    chmodSync(join(repo, "bin", name), 0o755);
  }
  sh(repo, "add", ".");
  sh(repo, "commit", "--quiet", "-m", "init");
  sh(repo, "push", "--quiet", "-u", "origin", "main");
});

afterEach(() => rmSync(tmp, { recursive: true, force: true }));

function env(path = `${join(repo, "bin")}:${process.env.PATH}`): Record<string, string> {
  const who = { NAME: "t", EMAIL: "t@example.com" };
  return {
    PATH: path,
    HOME: tmp,
    CLAUDE_USAGE_SNAPSHOT: snapshot,
    GIT_AUTHOR_NAME: who.NAME,
    GIT_AUTHOR_EMAIL: who.EMAIL,
    GIT_COMMITTER_NAME: who.NAME,
    GIT_COMMITTER_EMAIL: who.EMAIL,
  };
}

describe.each(runtimes)("under %s", (runtime) => {
  const run = (script: string, args: string[] = [], opts: { input?: string; path?: string } = {}) => {
    const r = spawnSync(runtime, [`.claude/skills/local-tasks/scripts/${script}`, ...args], {
      cwd: repo,
      env: env(opts.path),
      input: opts.input ?? "",
      encoding: "utf8",
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const status = () => {
    const resets_at = Math.floor(Date.now() / 1000) + 3600;
    const five_hour = { used_percentage: 90, resets_at };
    return run("statusline.ts", [], {
      input: JSON.stringify({ model: { display_name: "M" }, rate_limits: { five_hour } }),
    });
  };

  test("task-next lists the task", () => {
    const r = run("task-next.ts");
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
    const json = JSON.parse(r.out);
    expect(json.candidates[0]).toMatchObject({ id: "Z1-A", next: "impl" });
    expect(json.errors).toEqual([]);
  });

  test("preflight passes on a clean repo", () => {
    const r = run("task-preflight.ts");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).ok).toBe(true);
  });

  test("preflight reports a missing gh", () => {
    mkdirSync(join(tmp, "only-git"));
    symlinkSync(git, join(tmp, "only-git/git"));
    const r = run("task-preflight.ts", [], { path: join(tmp, "only-git") });
    expect(r.code).not.toBe(0);
    expect(JSON.parse(r.out).state.ghAuthenticated).toBe(false);
  });

  test("statusline stores a snapshot", () => {
    const r = status();
    expect(r.code).toBe(0);
    expect(r.out).toStartWith("M · 5h 90%");
    expect(existsSync(snapshot)).toBe(true);
  });

  test("usage-gate waits", () => {
    status();
    const r = run("usage-gate.ts");
    expect(r.code).toBe(3);
    expect(JSON.parse(r.out).action).toBe("wait");
  });

  test("usage-gate unknown", () => {
    expect(run("usage-gate.ts").code).toBe(4);
  });

  test("pr-gate merges", () => {
    const r = run("pr-gate.ts", ["7"]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toMatchObject({ verdict: "merge", openThreads: [] });
  });

  test("task-loop dry run", () => {
    const r = run("task-loop.ts", ["--dry-run"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("would start Z1-A");
  });

  test("task-loop runs a session", () => {
    const r = run("task-loop.ts", ["--max-tasks", "1"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("session ran");
    expect(r.out).toContain("skipped [Z1-A]");
    const logs = join(repo, ".claude/state/logs");
    const files = readdirSync(logs);
    expect(files).toHaveLength(1);
    expect(readFileSync(join(logs, files[0]!), "utf8")).toContain("session ran");
  });

  test("task-loop fails when claude is missing", () => {
    rmSync(join(repo, "bin/claude"));
    mkdirSync(join(tmp, "no-claude"));
    symlinkSync(git, join(tmp, "no-claude/git"));
    const r = run("task-loop.ts", ["--max-tasks", "1"], {
      path: `${join(repo, "bin")}:${join(tmp, "no-claude")}`,
    });
    expect(r.code).not.toBe(0);
  });
});
