import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { GodoMasterError } from "../errors.js";

export const WRITE_MAX_FILE_BYTES = 512 * 1024;
export const WRITE_MAX_FILES = 20;
export const WRITE_MAX_TOTAL_BYTES = 2 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  ".gd", ".tscn", ".tres", ".gdshader", ".shader", ".cfg", ".godot", ".json", ".md", ".txt",
]);
const BLOCKED_SEGMENTS = new Set([
  ".git", ".godot", "node_modules", ".claude", ".github", ".gitlab", ".vscode", ".idea",
  ".godomaster", ".ssh", ".gnupg",
]);
const BLOCKED_BASENAMES = /^(?:\.env(?:\.|$)|\.npmrc$|\.netrc$|id_rsa|.*\.(?:pem|key|p12|pfx)$)/i;
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export interface WriteFileSpec {
  path: string;
  content: string;
  expectedSha256?: string | undefined;
}

export interface WritePlanItem {
  path: string;
  action: "create" | "overwrite" | "unchanged";
  bytes: number;
  sha256: string;
  previousSha256: string | null;
  preview: string;
}

export interface WriteResult {
  root: string;
  dryRun: boolean;
  files: Array<Omit<WritePlanItem, "preview">>;
  totalBytes: number;
}

interface ResolvedTarget {
  relativePath: string;
  absolutePath: string;
  exists: boolean;
  previousSha256: string | null;
  previousContent: Buffer | null;
}

const rootQueues = new Map<string, Promise<unknown>>();

function sha256(value: Buffer | string): string {
  return createHash("sha256").update(value).digest("hex");
}

function normalizeRelativePath(value: string): string {
  if (!value || isAbsolute(value) || /^[A-Za-z]:/.test(value) || /^[\\/]{2}/.test(value)) {
    throw new GodoMasterError("Write path must be a project-relative path.", { code: "INVALID_INPUT" });
  }
  const normalized = value.replace(/\\/g, "/").replace(/^\.\//, "");
  const segments = normalized.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new GodoMasterError(`Invalid write path: ${value}`, { code: "INVALID_INPUT" });
  }
  for (const segment of segments) {
    const folded = segment.toLowerCase();
    if (BLOCKED_SEGMENTS.has(folded) || BLOCKED_BASENAMES.test(segment)) {
      throw new GodoMasterError(`Blocked write path segment: ${segment}`, { code: "PATH_FORBIDDEN" });
    }
    if (process.platform === "win32") {
      if (/[. ]$/.test(segment) || segment.includes(":") || WINDOWS_RESERVED.test(segment)) {
        throw new GodoMasterError(`Unsafe Windows write path segment: ${segment}`, { code: "PATH_FORBIDDEN" });
      }
    }
  }
  const filename = basename(normalized).toLowerCase();
  if (filename !== ".gitignore" && !ALLOWED_EXTENSIONS.has(extname(filename))) {
    throw new GodoMasterError(`Unsupported write extension: ${extname(filename) || "(none)"}`, { code: "INVALID_INPUT" });
  }
  return normalized;
}

async function resolveTarget(root: string, spec: WriteFileSpec): Promise<ResolvedTarget> {
  const relativePath = normalizeRelativePath(spec.path);
  const absolutePath = resolve(root, ...relativePath.split("/"));
  if (relative(root, absolutePath).startsWith(`..${sep}`)) {
    throw new GodoMasterError("Write path escapes the project root.", { code: "PATH_FORBIDDEN" });
  }

  let current = root;
  for (const segment of relativePath.split("/").slice(0, -1)) {
    current = resolve(current, segment);
    try {
      const stats = await lstat(current);
      if (stats.isSymbolicLink()) {
        throw new GodoMasterError(`Write path traverses a symbolic link: ${relativePath}`, { code: "PATH_FORBIDDEN" });
      }
      if (!stats.isDirectory()) {
        throw new GodoMasterError(`Write parent is not a directory: ${relativePath}`, { code: "INVALID_INPUT" });
      }
    } catch (error) {
      if (error instanceof GodoMasterError) throw error;
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") break;
      throw error;
    }
  }

  try {
    const stats = await lstat(absolutePath);
    if (stats.isSymbolicLink()) {
      throw new GodoMasterError(`Refusing to overwrite a symbolic link: ${relativePath}`, { code: "PATH_FORBIDDEN" });
    }
    if (!stats.isFile()) {
      throw new GodoMasterError(`Write target is not a regular file: ${relativePath}`, { code: "INVALID_INPUT" });
    }
    const content = await readFile(absolutePath);
    return {
      relativePath,
      absolutePath,
      exists: true,
      previousSha256: sha256(content),
      previousContent: content,
    };
  } catch (error) {
    if (error instanceof GodoMasterError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return { relativePath, absolutePath, exists: false, previousSha256: null, previousContent: null };
    }
    throw error;
  }
}

function validateContent(spec: WriteFileSpec): { buffer: Buffer; hash: string } {
  if (typeof spec.content !== "string" || spec.content.includes("\0")) {
    throw new GodoMasterError(`Write content must be UTF-8 text: ${spec.path}`, { code: "INVALID_INPUT" });
  }
  const buffer = Buffer.from(spec.content, "utf8");
  if (buffer.byteLength > WRITE_MAX_FILE_BYTES) {
    throw new GodoMasterError(`Write file exceeds ${WRITE_MAX_FILE_BYTES} bytes: ${spec.path}`, { code: "WRITE_LIMIT_EXCEEDED" });
  }
  return { buffer, hash: sha256(buffer) };
}

async function ensureDirectory(root: string, absoluteDirectory: string, createdDirectories: string[]): Promise<void> {
  const relativeDirectory = relative(root, absoluteDirectory);
  if (!relativeDirectory) return;
  let current = root;
  for (const segment of relativeDirectory.split(sep).filter(Boolean)) {
    current = resolve(current, segment);
    try {
      const stats = await lstat(current);
      if (stats.isSymbolicLink()) {
        throw new GodoMasterError(`Write parent traverses a symbolic link: ${relativeDirectory}`, { code: "PATH_FORBIDDEN" });
      }
      if (!stats.isDirectory()) {
        throw new GodoMasterError(`Write parent is not a directory: ${relativeDirectory}`, { code: "INVALID_INPUT" });
      }
    } catch (error) {
      if (error instanceof GodoMasterError) throw error;
      if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
        await mkdir(current);
        createdDirectories.push(current);
      } else {
        throw error;
      }
    }
  }
}

async function atomicWrite(path: string, buffer: Buffer): Promise<void> {
  const temp = resolve(dirname(path), `.${basename(path)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  try {
    await writeFile(temp, buffer, { flag: "wx", mode: 0o600 });
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

export async function planFileSet(root: string, files: WriteFileSpec[], dryRun = false): Promise<WriteResult> {
  if (!Array.isArray(files) || files.length === 0) {
    throw new GodoMasterError("At least one file is required.", { code: "INVALID_INPUT" });
  }
  if (files.length > WRITE_MAX_FILES) {
    throw new GodoMasterError(`At most ${WRITE_MAX_FILES} files are allowed per write.`, { code: "WRITE_LIMIT_EXCEEDED" });
  }
  const canonicalRoot = await realpath(root);
  const seen = new Set<string>();
  let totalBytes = 0;
  const plan: WritePlanItem[] = [];
  const targets: ResolvedTarget[] = [];

  for (const spec of files) {
    const target = await resolveTarget(canonicalRoot, spec);
    const key = target.relativePath.toLowerCase();
    if (seen.has(key)) {
      throw new GodoMasterError(`Duplicate write path: ${target.relativePath}`, { code: "WRITE_CONFLICT" });
    }
    seen.add(key);
    const { buffer, hash } = validateContent(spec);
    totalBytes += buffer.byteLength;
    if (totalBytes > WRITE_MAX_TOTAL_BYTES) {
      throw new GodoMasterError(`Write batch exceeds ${WRITE_MAX_TOTAL_BYTES} bytes.`, { code: "WRITE_LIMIT_EXCEEDED" });
    }
    if (target.exists) {
      if (!spec.expectedSha256) {
        throw new GodoMasterError(`Existing file requires expectedSha256: ${target.relativePath}`, {
          code: "WRITE_CONFLICT",
          details: { currentSha256: target.previousSha256 },
        });
      }
      if (spec.expectedSha256.toLowerCase() !== target.previousSha256) {
        throw new GodoMasterError(`expectedSha256 does not match current file: ${target.relativePath}`, {
          code: "WRITE_CONFLICT",
          details: { currentSha256: target.previousSha256 },
        });
      }
    }
    targets.push(target);
    plan.push({
      path: target.relativePath,
      action: !target.exists ? "create" : target.previousSha256 === hash ? "unchanged" : "overwrite",
      bytes: buffer.byteLength,
      sha256: hash,
      previousSha256: target.previousSha256,
      preview: spec.content.slice(0, 500),
    });
  }

  if (dryRun) {
    return {
      root: canonicalRoot,
      dryRun: true,
      files: plan.map(({ preview: _preview, ...item }) => item),
      totalBytes,
    };
  }

  const previousQueue = rootQueues.get(canonicalRoot) ?? Promise.resolve();
  const operation = previousQueue.then(async () => {
    const createdDirectories: string[] = [];
    const written: Array<{ target: ResolvedTarget; buffer: Buffer }> = [];
    try {
      for (let index = 0; index < files.length; index += 1) {
        const target = targets[index];
        const spec = files[index];
        if (!target || !spec) continue;
        if (plan[index]?.action === "unchanged") continue;
        await ensureDirectory(canonicalRoot, dirname(target.absolutePath), createdDirectories);
        await atomicWrite(target.absolutePath, Buffer.from(spec.content, "utf8"));
        written.push({ target, buffer: Buffer.from(spec.content, "utf8") });
        const verify = await readFile(target.absolutePath);
        if (sha256(verify) !== plan[index]?.sha256) {
          throw new GodoMasterError(`Write verification failed: ${target.relativePath}`, { code: "IO_ERROR" });
        }
      }
    } catch (error) {
      const residualPaths: string[] = [];
      for (const item of [...written].reverse()) {
        try {
          if (item.target.previousContent) {
            await atomicWrite(item.target.absolutePath, item.target.previousContent);
          } else {
            await rm(item.target.absolutePath, { force: true });
          }
        } catch {
          residualPaths.push(item.target.relativePath);
        }
      }
      for (const directory of [...createdDirectories].reverse()) {
        await rmdir(directory).catch(() => undefined);
      }
      if (residualPaths.length > 0) {
        throw new GodoMasterError("Write transaction failed and rollback was incomplete.", {
          code: "WRITE_ROLLBACK_FAILED",
          details: { residualPaths },
          cause: error,
        });
      }
      throw error;
    }
    return {
      root: canonicalRoot,
      dryRun: false,
      files: plan.map(({ preview: _preview, ...item }) => item),
      totalBytes,
    } satisfies WriteResult;
  });
  rootQueues.set(canonicalRoot, operation.catch(() => undefined));
  return operation;
}

export function previewPlan(plan: WriteResult): Array<WritePlanItem> {
  return plan.files.map((file) => ({ ...file, preview: "" }));
}
