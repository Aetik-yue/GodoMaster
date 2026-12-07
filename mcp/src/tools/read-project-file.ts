import { createHash } from "node:crypto";
import { displayPath, readTextFile } from "../lib/safe-fs.js";

export interface ReadProjectFileInput {
  path: string;
  offset?: number | undefined;
  limit?: number | undefined;
  maxChars?: number | undefined;
}

export interface ReadProjectFileOutput {
  path: string;
  lineStart: number;
  lineEnd: number;
  totalLines: number;
  content: string;
  truncated: boolean;
  nextOffset?: number;
  sourceContentHash: string;
  contentHash: string;
}

export async function readProjectFile(
  root: string,
  input: ReadProjectFileInput,
): Promise<ReadProjectFileOutput> {
  if (input.path.startsWith("res://")) input = { ...input, path: input.path.slice("res://".length) };
  const record = await readTextFile(root, input.path, 1024 * 1024);
  const lines = record.content.split(/\r?\n/);
  const offset = Math.max(0, Math.floor(input.offset ?? 0));
  const limit = Math.max(1, Math.floor(input.limit ?? 200));
  const maxChars = Math.min(30_000, Math.max(1_000, Math.floor(input.maxChars ?? 30_000)));
  const selected = lines.slice(offset, offset + limit);
  let content = selected.join("\n");
  let truncated = false;
  if (content.length > maxChars) {
    content = `${content.slice(0, maxChars - 16).trimEnd()}\n… [truncated]`;
    truncated = true;
  }
  const nextOffset = offset + selected.length < lines.length ? offset + selected.length : undefined;
  return {
    path: displayPath(root, record.path),
    lineStart: offset + 1,
    lineEnd: offset + selected.length,
    totalLines: lines.length,
    content,
    truncated,
    ...(nextOffset !== undefined ? { nextOffset } : {}),
    sourceContentHash: record.sha256,
    contentHash: createHash("sha256").update(content, "utf8").digest("hex"),
  };
}
