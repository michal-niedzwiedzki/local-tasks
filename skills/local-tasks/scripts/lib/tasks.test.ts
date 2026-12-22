import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  branchName,
  compareIds,
  findTaskBranch,
  isReady,
  loadTasks,
  nextStep,
  parseId,
  parseTask,
  parseTrigger,
  restrictTo,
  reviewFog,
  selectTasks,
  type TaskMeta,
} from "./tasks.ts";

const file = (fm: string) => `---\n${fm}\n---\n\n# Body\n`;

const base = `id: Z2-FIRST-FLOW
title: "First flow: account, reports"
kind: work
type: feat
summary: "Sign-up with SMS and a password."
depends_on: [Z1-DATA-MODEL, Z6-WEB-VITE]
status: specified
model: sonnet`;

function task(id: string, over: Partial<TaskMeta> = {}): TaskMeta {
  return {
    id,
    title: id,
    kind: "work",
    type: "feat",
    status: "new",
    model: "sonnet",
    dependsOn: [],
    ...over,
  };
}

describe("ids", () => {
  test("parses Z<n>-<ABBREV> without zero padding", () => {
    expect(parseId("Z12-PAYOUT-ACCT")).toEqual({ n: 12, abbrev: "PAYOUT-ACCT" });
    expect(parseId("Z012-PAYOUT")).toBeNull();
    expect(parseId("Z12")).toBeNull();
    expect(parseId("z12-payout")).toBeNull();
    expect(parseId("Z12-payout")).toBeNull();
  });

  test("sorts naturally: by number, then abbreviation", () => {
    const ids = ["Z10-B", "Z2-Z", "Z2-A", "Z1-X"];
    expect(ids.sort(compareIds)).toEqual(["Z1-X", "Z2-A", "Z2-Z", "Z10-B"]);
  });

  test("derives lowercase branch names and finds them locally and on origin", () => {
    expect(branchName("feat", "Z12-PAYOUT-ACCT")).toBe("feat/z12-payout-acct");
    const branches = ["main", "origin/fix/z3-login", "feat/z12-payout-acct"];
    expect(findTaskBranch(branches, "Z12-PAYOUT-ACCT")).toBe("feat/z12-payout-acct");
    expect(findTaskBranch(branches, "Z3-LOGIN")).toBe("fix/z3-login");
    expect(findTaskBranch(branches, "Z1-OTHER")).toBeNull();
    expect(findTaskBranch(["feat/z12-payout-acct-v2"], "Z12-PAYOUT-ACCT")).toBeNull();
  });
});

describe("parseTask", () => {
  test("parses the YAML front matter with quoted free text", () => {
    expect(parseTask(file(base))).toEqual({
      id: "Z2-FIRST-FLOW",
      title: "First flow: account, reports",
      kind: "work",
      type: "feat",
      status: "specified",
      model: "sonnet",
      dependsOn: ["Z1-DATA-MODEL", "Z6-WEB-VITE"],
    });
  });

  test("kind defaults to work; decision and map need no commit type", () => {
    expect(parseTask(file(base.replace("kind: work\n", ""))).kind).toBe("work");
    const decision = `id: Z3-PAY-MODEL\ntitle: "Who pays the fee?"\nkind: decision\nstatus: new\nparent: Z1-PAYMENTS`;
    const t = parseTask(file(decision));
    expect(t.kind).toBe("decision");
    expect(t.parent).toBe("Z1-PAYMENTS");
  });

  test("fog needs a trigger and out-of-scope needs a reason", () => {
    const fog = `id: Z4-ORG-GAPS\ntitle: "Org gaps"\nkind: decision\nstatus: fog`;
    expect(() => parseTask(file(fog))).toThrow("needs a trigger");
    expect(parseTask(file(`${fog}\ntrigger: "Z1-ORG done"`)).trigger).toBe("Z1-ORG done");
    const dropped = `id: Z5-OLD\ntitle: "Old"\nkind: decision\nstatus: out-of-scope`;
    expect(() => parseTask(file(dropped))).toThrow("needs a reason");
    expect(parseTask(file(`${dropped}\nreason: "not for v1"`)).reason).toBe("not for v1");
  });

  test("a fog work item may lack type and model until it is promoted", () => {
    const fog = `id: Z8-SMS-2FA\ntitle: "SMS login"\nkind: work\nstatus: fog\ntrigger: "provider chosen"`;
    expect(parseTask(file(fog)).type).toBe("");
    expect(() => parseTask(file(fog.replace("fog", "new").replace("status: new", "status: new")))).toThrow(
      "Conventional",
    );
    expect(() => parseTask(file(`${fog}\ntype: wish`))).toThrow("invalid type");
  });

  test("rejects malformed ids, statuses, kinds, dependencies and commit types", () => {
    expect(() => parseTask(file(base.replace("Z2-FIRST-FLOW", "Z002")))).toThrow("invalid id");
    expect(() => parseTask(file(base.replace("specified", "ready")))).toThrow("invalid status");
    expect(() => parseTask(file(base.replace("kind: work", "kind: epic")))).toThrow("invalid kind");
    expect(() => parseTask(file(base.replace("Z6-WEB-VITE", "z6")))).toThrow("invalid dependency");
    expect(() => parseTask(file(base.replace("type: feat", "type: wish")))).toThrow("Conventional");
    expect(() => parseTask("# no front matter")).toThrow("missing front matter");
    expect(() => parseTask(file(`${base}\nblocked: unquoted: colon`))).toThrow("valid YAML");
  });
});

describe("nextStep", () => {
  test("maps work statuses to steps and decisions to grilling", () => {
    expect(nextStep(task("Z1-A", { status: "new" }))).toBe("review");
    expect(nextStep(task("Z1-A", { status: "reviewed" }))).toBe("discuss");
    expect(nextStep(task("Z1-A", { status: "specified" }))).toBe("impl");
    expect(nextStep(task("Z1-A", { status: "in_progress" }))).toBe("resume");
    expect(nextStep(task("Z1-A", { kind: "decision", status: "new" }))).toBe("grill");
    expect(() => nextStep(task("Z1-A", { status: "done" }))).toThrow();
  });
});

describe("selectTasks", () => {
  test("only unblocked tasks are candidates, in natural order", () => {
    const tasks = [
      task("Z10-LATE", { status: "specified" }),
      task("Z1-DONE", { status: "done" }),
      task("Z2-EARLY", { status: "new" }),
      task("Z3-WAITS", { status: "specified", dependsOn: ["Z2-EARLY"] }),
      task("Z4-STOPPED", { blocked: "needs a decision" }),
    ];
    const s = selectTasks(tasks);
    expect(s.candidates.map((c) => [c.id, c.next])).toEqual([
      ["Z2-EARLY", "review"],
      ["Z10-LATE", "impl"],
    ]);
    expect(s.blocked).toEqual([
      { id: "Z3-WAITS", reason: "depends on Z2-EARLY" },
      { id: "Z4-STOPPED", reason: "blocked: needs a decision" },
    ]);
  });

  test("a dependency counts only when done; dropped and unknown ones block with a reason", () => {
    const tasks = [
      task("Z1-DROPPED", { status: "out-of-scope", reason: "x" }),
      task("Z2-A", { dependsOn: ["Z1-DROPPED"] }),
      task("Z3-B", { dependsOn: ["Z9-GHOST"] }),
    ];
    expect(selectTasks(tasks).blocked).toEqual([
      { id: "Z2-A", reason: "depends on dropped task Z1-DROPPED" },
      { id: "Z3-B", reason: "unknown dependency Z9-GHOST" },
    ]);
  });

  test("skips fog, maps, finished tasks and the skip list", () => {
    const tasks = [
      task("Z1-FOG", { status: "fog", trigger: "later" }),
      task("Z2-MAP", { kind: "map" }),
      task("Z3-DONE", { status: "done" }),
      task("Z4-SKIPPED"),
      task("Z5-OK"),
    ];
    expect(selectTasks(tasks, ["Z4-SKIPPED"]).candidates.map((c) => c.id)).toEqual(["Z5-OK"]);
  });

  test("started work comes first and resumes; decisions are never resumed", () => {
    const tasks = [
      task("Z1-FIRST", { status: "specified" }),
      task("Z2-STARTED", { status: "specified" }),
      task("Z3-ASK", { kind: "decision" }),
    ];
    const s = selectTasks(tasks, [], ["Z2-STARTED", "Z3-ASK"]);
    expect(s.candidates.map((c) => [c.id, c.next])).toEqual([
      ["Z2-STARTED", "resume"],
      ["Z1-FIRST", "impl"],
      ["Z3-ASK", "grill"],
    ]);
  });

  test("restrictTo keeps one task and explains why another is not available", () => {
    const s = selectTasks([task("Z1-A"), task("Z2-B", { dependsOn: ["Z1-A"] })]);
    expect(restrictTo(s, "Z1-A").candidates.map((c) => c.id)).toEqual(["Z1-A"]);
    expect(restrictTo(s, "Z2-B").reason).toBe("Z2-B is blocked: depends on Z1-A");
    expect(restrictTo(s, "Z9-X").reason).toBe("Z9-X is not an open task");
  });
});

describe("isReady (derived, never stored)", () => {
  const byId = (...ts: TaskMeta[]) => new Map(ts.map((t) => [t.id, t]));

  test("specified work with all dependencies done is ready", () => {
    const dep = task("Z1-DEP", { status: "done" });
    const t = task("Z2-T", { status: "specified", dependsOn: ["Z1-DEP"] });
    expect(isReady(t, byId(dep, t))).toBe(true);
    expect(isReady({ ...t, dependsOn: ["Z3-OPEN"] }, byId(dep, t, task("Z3-OPEN")))).toBe(false);
    expect(isReady({ ...t, blocked: "stop" }, byId(dep, t))).toBe(false);
    expect(isReady({ ...t, status: "reviewed" }, byId(dep, t))).toBe(false);
  });
});

describe("fog triggers", () => {
  test("a trigger naming only tasks is machine checkable, anything else is judgment", () => {
    expect(parseTrigger("Z5-ORG-MODEL done")).toEqual({ kind: "tasks", ids: ["Z5-ORG-MODEL"] });
    expect(parseTrigger("Z5-ORG, Z7-PAY done")).toEqual({
      kind: "tasks",
      ids: ["Z5-ORG", "Z7-PAY"],
    });
    expect(parseTrigger("when a customer on Microsoft 365 asks").kind).toBe("judgment");
    expect(parseTrigger("Z5-ORG done and a customer asks").kind).toBe("judgment");
  });

  test("reviewFog separates fired, waiting and judgment triggers", () => {
    const tasks = [
      task("Z1-ORG", { status: "done" }),
      task("Z2-OPEN"),
      task("Z3-FIRED", { status: "fog", trigger: "Z1-ORG done" }),
      task("Z4-WAIT", { status: "fog", trigger: "Z1-ORG, Z2-OPEN" }),
      task("Z5-JUDGE", { status: "fog", trigger: "when mail volume grows" }),
    ];
    const r = reviewFog(tasks);
    expect(r.fired.map((f) => f.id)).toEqual(["Z3-FIRED"]);
    expect(r.waiting.map((f) => f.id)).toEqual(["Z4-WAIT"]);
    expect(r.judgment.map((f) => f.id)).toEqual(["Z5-JUDGE"]);
  });
});

describe("loadTasks", () => {
  test("a missing folder gives nothing", async () => {
    const root = join(mkdtempSync(join(tmpdir(), "lt-")), "none");
    expect(await loadTasks(root)).toEqual({ tasks: [], errors: [] });
  });

  test("reads open and archived tasks, skipping empty and hidden folders", async () => {
    const root = mkdtempSync(join(tmpdir(), "lt-"));
    const put = (folder: string, id: string, status: string) => {
      mkdirSync(join(root, folder), { recursive: true });
      const text = `---\nid: ${id}\ntype: chore\nstatus: ${status}\n---\n`;
      writeFileSync(join(root, folder, "task.md"), text);
    };
    put("Z1-A", "Z1-A", "new");
    put("archive/Z2-B", "Z2-B", "done");
    put(".hidden", "Z9-H", "new");
    mkdirSync(join(root, "Z3-C"));
    const { tasks, errors } = await loadTasks(root);
    expect(tasks.map((t) => t.id)).toEqual(["Z1-A", "Z2-B"]);
    expect(errors).toEqual([]);
  });
});

test("a map is not a list of dependencies, and errors name the line of the file", () => {
  const head = "---\nid: Z1-A\ntype: chore\nstatus: new\n";
  expect(() => parseTask(`${head}depends_on: {Z1-B}\n---\n`)).toThrow("depends_on");
  expect(() => parseTask(`${head}depends_on:\n- Z1-B\n---\n`)).toThrow("line 6");
});
