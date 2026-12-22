// Repo settings of the local-tasks skill: front matter of docs/tasks/CONFIG.md. Every key is
// optional; the defaults below apply to missing ones. Unknown keys are ignored.
import { parseFrontMatter, type FrontMatter } from "./front-matter.ts";
import { CODERABBIT, NO_BOT, type ReviewGate } from "./pr-gate.ts";

export const CONFIG_PATH = "docs/tasks/CONFIG.md";

export type Config = {
  /** null = detect from origin/HEAD, falling back to "main". */
  defaultBranch: string | null;
  /** Run before finishing a change; empty = the agent looks for the project's own check. */
  checkCmd: string;
  /** Run after pulling new commits (for example `bun install`); empty = nothing. */
  installCmd: string;
  reviewGate: "none" | "coderabbit";
  /** CI checks the merge gate waits for. */
  requiredChecks: string[];
};

export const DEFAULT_CONFIG: Config = {
  defaultBranch: null,
  checkCmd: "",
  installCmd: "",
  reviewGate: "none",
  requiredChecks: [],
};

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function parseConfig(source: string | null): Config {
  if (!source) return { ...DEFAULT_CONFIG };
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match?.[1]) return { ...DEFAULT_CONFIG };
  let f: FrontMatter;
  try {
    f = parseFrontMatter(match[1]);
  } catch (e) {
    throw new Error(`CONFIG.md: ${(e as Error).message}`);
  }
  const gate = text(f.review_gate) || DEFAULT_CONFIG.reviewGate;
  if (gate !== "none" && gate !== "coderabbit")
    throw new Error(`CONFIG.md: review_gate must be none or coderabbit, got "${gate}"`);
  const checks = f.required_checks ?? [];
  if (!Array.isArray(checks)) throw new Error("CONFIG.md: required_checks must be a [list]");
  return {
    defaultBranch: text(f.default_branch) || null,
    checkCmd: text(f.check_cmd),
    installCmd: text(f.install_cmd),
    reviewGate: gate,
    requiredChecks: checks.map(String),
  };
}

export async function loadConfig(path = CONFIG_PATH): Promise<Config> {
  const file = Bun.file(path);
  return parseConfig((await file.exists()) ? await file.text() : null);
}

export function reviewGateOf(config: Config): ReviewGate {
  return config.reviewGate === "coderabbit" ? CODERABBIT : NO_BOT;
}
