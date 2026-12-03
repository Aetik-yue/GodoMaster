import { createHash } from "node:crypto";
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";

const BLOCKED_SEGMENTS = new Set([".git", ".godot", "node_modules"]);
const BLOCKED_BASENAMES = /^\.env(?:\.|$)/i;

function normalizedSegment(segment: string): string {
  return process.platform === "win32" ? segment.toLowerCase() : segment;
}

function isBlockedSegment(segment: string): boolean {
  return BLOCKED_SEGMENTS.has(normalizedSegment(segment));
}

export class SafeFsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeFsError";
  }
}

function pathComparisonValue(path: string): string {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

export function isWithinRoot(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

function assertAllowedSegments(relativePath: string): void {
  const segments = relativePath.split(/[\\/]+/).filter(Boolean);
  for (const segment of segments) {
    if (isBlockedSegment(segment) || BLOCKED_BASENAMES.test(segment)) {
      throw new SafeFsError(`Blocked path segment: ${segment}`);
    }
  }
}

export async function resolveSafePath(root: string, candidate: string): Promise<string> {
  const absoluteRoot = await realpath(root);
  const absoluteCandidate = isAbsolute(candidate) ? candidate : resolve(root, candidate);
  let realCandidate: string;
  try {
    realCandidate = await realpath(absoluteCandidate);
  } catch {
    throw new SafeFsError(`Path does not exist: ${candidate}`);
  }
  if (!isWithinRoot(absoluteRoot, realCandidate)) {
    throw new SafeFsError(`Path escapes the allowed root: ${candidate}`);
  }
  assertAllowedSegments(relative(absoluteRoot, realCandidate));
  return realCandidate;
}

export async function readTextFile(
  root: string,
  candidate: string,
  maxBytes: number,
): Promise<{ path: string; content: string; bytes: number; sha256: string }> {
  const safePath = await resolveSafePath(root, candidate);
  const stats = await lstat(safePath);
  if (!stats.isFile()) throw new SafeFsError(`Not a regular file: ${candidate}`);
  if (stats.size > maxBytes) {
    throw new SafeFsError(`File exceeds the ${maxBytes}-byte limit: ${candidate}`);
  }
  const buffer = await readFile(safePath);
  if (buffer.includes(0)) throw new SafeFsError(`Binary files are not supported: ${candidate}`);
  return {
    path: safePath,
    content: buffer.toString("utf8"),
    bytes: buffer.byteLength,
    sha256: createHash("sha256").update(buffer).digest("hex"),
  };
}

export interface WalkOptions {
  maxFiles: number;
  extensions?: Set<string>;
}

export interface WalkResult {
  files: string[];
  truncated: boolean;
  skipped: number;
}

export async function walkTextFiles(root: string, options: WalkOptions): Promise<WalkResult> {
  const safeRoot = await realpath(root);
  const files: string[] = [];
  let skipped = 0;
  let truncated = false;

  async function visit(directory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      skipped += 1;
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (isBlockedSegment(entry.name) || BLOCKED_BASENAMES.test(entry.name)) {
        skipped += 1;
        continue;
      }
      const fullPath = resolve(directory, entry.name);
      if (entry.isSymbolicLink()) {
        skipped += 1;
        continue;
      }
      if (entry.isDirectory()) {
        await visit(fullPath);
        if (truncated) return;
        continue;
      }
      if (!entry.isFile()) {
        skipped += 1;
        continue;
      }
      if (options.extensions && !options.extensions.has(entry.name.toLowerCase().split(".").pop() ?? "")) {
        continue;
      }
      try {
        const safePath = await resolveSafePath(safeRoot, fullPath);
        const rel = relative(safeRoot, safePath);
        assertAllowedSegments(rel);
        const stats = await lstat(safePath);
        if (!stats.isFile() || stats.size > 1024 * 1024) {
          skipped += 1;
          continue;
        }
        if (files.length >= options.maxFiles) {
          truncated = true;
          return;
        }
        files.push(safePath);
      } catch {
        skipped += 1;
      }
    }
  }

  await visit(safeRoot);
  return { files, truncated, skipped };
}

export function displayPath(root: string, fullPath: string): string {
  const rel = relative(root, fullPath);
  return rel.split(sep).join("/") || basename(fullPath);
}

export function comparisonPath(path: string): string {
  return pathComparisonValue(path);
}
