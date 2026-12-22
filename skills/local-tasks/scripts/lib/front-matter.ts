// Parses the small YAML subset the local-tasks skill writes: flat `key: value` lines, quoted or
// bare strings, one-line [lists] and comments. Anything else is an error, never a silent misread.

export type Value = string | string[] | Record<string, never> | null;
export type FrontMatter = Record<string, Value>;

const QUOTED = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*')/;
const COMMENT_OR_END = /^(\s+#.*|\s*)$/;

function unquote(token: string): string {
  return token.startsWith("'")
    ? token.slice(1, -1).replaceAll("''", "'")
    : (JSON.parse(token) as string);
}

/** A bare (unquoted) scalar, already trimmed and without its comment. */
function bare(value: string): string | null {
  if (/^(|~|null|Null|NULL|false|False|FALSE)$/.test(value)) return null;
  if (/^[|>&*!%@`\[\]{}"']/.test(value)) throw new Error(`unsupported value "${value}"`);
  if (/^- |^-$|:(\s|$)/.test(value)) throw new Error(`quote this value: ${value}`);
  return value;
}

function list(source: string): string[] {
  const items: string[] = [];
  let rest = source.slice(1).trimStart();
  while (!rest.startsWith("]")) {
    const quoted = rest.match(QUOTED)?.[1];
    const token = quoted ?? rest.match(/^[^,\]]*/)![0];
    const item = quoted ? unquote(quoted) : bare(token.trim());
    if (item === null) throw new Error("empty or unterminated list");
    if (!quoted && /\s#/.test(item)) throw new Error("comment inside a list");
    items.push(item);
    rest = rest.slice(token.length).trimStart();
    if (rest.startsWith(",")) rest = rest.slice(1).trimStart();
    else if (!rest.startsWith("]")) throw new Error("unterminated list");
  }
  if (!COMMENT_OR_END.test(rest.slice(1))) throw new Error("text after the list");
  return items;
}

function parseValue(raw: string): Value {
  const value = raw.trim();
  if (value.startsWith("#")) return null;
  if (value.startsWith("[")) return list(value);
  if (value.startsWith("{")) {
    // Only unknown keys may hold a map. Its content is not read, but it must not look empty:
    // a map where a list belongs has to fail the caller's list check.
    if (!/\}(\s+#.*)?$/.test(value)) throw new Error("unterminated map");
    return {};
  }
  if (value.startsWith('"') || value.startsWith("'")) {
    const token = value.match(QUOTED)?.[1];
    if (!token) throw new Error("unterminated quote");
    if (!COMMENT_OR_END.test(value.slice(token.length))) throw new Error("text after the quote");
    return unquote(token);
  }
  return bare(value.replace(/\s+#.*$/, ""));
}

/** `firstLine` is the number error messages give the first line of `source`. */
export function parseFrontMatter(source: string, firstLine = 1): FrontMatter {
  const result = new Map<string, Value>();
  for (const [i, line] of source.split(/\r?\n/).entries()) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    try {
      const m = line.match(/^([A-Za-z_][\w-]*):(?:\s+(.*))?$/);
      if (!m) throw new Error("expected `key: value` with no indentation");
      const key = m[1]!;
      if (result.has(key)) throw new Error(`duplicate key "${key}"`);
      result.set(key, parseValue(m[2] ?? ""));
    } catch (e) {
      throw new Error(`line ${i + firstLine}: ${(e as Error).message}`);
    }
  }
  return Object.fromEntries(result);
}
