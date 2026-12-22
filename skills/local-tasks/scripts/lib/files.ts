// The two file operations the scripts need beyond node:fs.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export async function readTextIfExists(path: string): Promise<string | null> {
  try {
    // Some editors write a byte order mark, which would hide a front matter block.
    return (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Creates the parent folders first. */
export async function writeTextFile(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}
