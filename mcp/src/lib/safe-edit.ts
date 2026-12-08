import { lstat, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { GodoMasterError } from "../errors.js";
import { readTextFile } from "./safe-fs.js";
import { planFileSet, type WriteFileSpec } from "./safe-write.js";

export type EditAction = "create" | "overwrite" | "unchanged" | "patch" | "rename" | "delete";

export type EditOperation =
  | { kind: "write"; path: string; content: string; expectedSha256?: string | undefined }
  | {
      kind: "patch";
      path: string;
      expectedSha256: string;
      replacements: Array<{ oldText: string; newText: string; replaceAll?: boolean | undefined }>;
    }
  | { kind: "rename"; path: string; to: string; expectedSha256: string }
  | { kind: "delete"; path: string; expectedSha256: string };

export interface EditPlanItem {
  kind: EditOperation["kind"];
  path: string;
  targetPath?: string;
  action: EditAction;
  bytes: number;
  sha256: string;
  previousSha256: string | null;
}

export interface EditFilesResult {
  root: string;
  dryRun: boolean;
  applied: boolean;
  operations: EditPlanItem[];
  totalBytes: number;
  warnings: string[];
}

interface PreparedWrite {
  spec: WriteFileSpec;
  kind: "write" | "patch";
  item: EditPlanItem;
}

interface PreparedMutation {
  kind: "rename" | "delete";
  path: string;
  targetPath?: string;
  content: string;
  previousSha256: string;
  item: EditPlanItem;
}

function normalizeKey(value: string): string {
  return value.replace(/\\/g, "/").toLowerCase();
}

function applyReplacements(content: string, replacements: Array<{ oldText: string; newText: string; replaceAll?: boolean | undefined }>): string {
  let result = content;
  for (const replacement of replacements) {
    if (!replacement.oldText) {
      throw new GodoMasterError("Patch oldText must not be empty.", { code: "INVALID_INPUT" });
    }
    const occurrences = result.split(replacement.oldText).length - 1;
    if (occurrences === 0) {
      throw new GodoMasterError(`Patch anchor was not found: ${replacement.oldText.slice(0, 120)}`, { code: "WRITE_CONFLICT" });
    }
    if (occurrences > 1 && replacement.replaceAll !== true) {
      throw new GodoMasterError(`Patch anchor occurs ${occurrences} times; set replaceAll or use a more specific anchor.`, {
        code: "WRITE_CONFLICT",
      });
    }
    result = replacement.replaceAll === true
      ? result.split(replacement.oldText).join(replacement.newText)
      : result.replace(replacement.oldText, replacement.newText);
  }
  return result;
}

async function validateDeleteable(root: string, path: string, content: string, expectedSha256: string): Promise<{ content: string; hash: string }> {
  const record = await readTextFile(root, path, 1024 * 1024);
  if (record.sha256 !== expectedSha256.toLowerCase()) {
    throw new GodoMasterError(`expectedSha256 does not match current file: ${path}`, {
      code: "WRITE_CONFLICT",
      details: { currentSha256: record.sha256 },
    });
  }
  await planFileSet(root, [{ path, content, expectedSha256: record.sha256 }], true);
  return { content: record.content, hash: record.sha256 };
}

async function requireExistingParent(root: string, target: string): Promise<void> {
  const parent = dirname(target);
  try {
    const stats = await lstat(parent);
    if (!stats.isDirectory()) {
      throw new GodoMasterError(`Rename target parent is not a directory: ${target}`, { code: "INVALID_INPUT" });
    }
  } catch (error) {
    if (error instanceof GodoMasterError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      throw new GodoMasterError(`Rename target parent does not exist: ${target}`, { code: "INVALID_INPUT" });
    }
    throw error;
  }
}

export async function editFiles(
  root: string,
  operations: EditOperation[],
  dryRun = false,
): Promise<EditFilesResult> {
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new GodoMasterError("At least one edit operation is required.", { code: "INVALID_INPUT" });
  }
  if (operations.length > 20) {
    throw new GodoMasterError("At most 20 edit operations are allowed per call.", { code: "WRITE_LIMIT_EXCEEDED" });
  }
  const writes: PreparedWrite[] = [];
  const mutations: PreparedMutation[] = [];
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const operation of operations) {
    const key = normalizeKey(operation.path);
    if (seen.has(key)) throw new GodoMasterError(`Duplicate edit path: ${operation.path}`, { code: "WRITE_CONFLICT" });
    seen.add(key);
    if (operation.kind === "write") {
      const spec: WriteFileSpec = {
        path: operation.path,
        content: operation.content,
        ...(operation.expectedSha256 ? { expectedSha256: operation.expectedSha256 } : {}),
      };
      const planned = await planFileSet(root, [spec], true);
      const item = planned.files[0];
      if (!item) throw new GodoMasterError("Write plan produced no file entry.", { code: "INTERNAL_ERROR" });
      writes.push({
        spec,
        kind: "write",
        item: { kind: "write", ...item },
      });
      totalBytes += item.bytes;
      continue;
    }
    if (operation.kind === "patch") {
      const record = await readTextFile(root, operation.path, 1024 * 1024);
      if (record.sha256 !== operation.expectedSha256.toLowerCase()) {
        throw new GodoMasterError(`expectedSha256 does not match current file: ${operation.path}`, {
          code: "WRITE_CONFLICT",
          details: { currentSha256: record.sha256 },
        });
      }
      const content = applyReplacements(record.content, operation.replacements);
      const spec: WriteFileSpec = {
        path: operation.path,
        content,
        expectedSha256: record.sha256,
      };
      const planned = await planFileSet(root, [spec], true);
      const item = planned.files[0];
      if (!item) throw new GodoMasterError("Patch plan produced no file entry.", { code: "INTERNAL_ERROR" });
      writes.push({
        spec,
        kind: "patch",
        item: {
          kind: "patch",
          ...item,
          action: item.action === "unchanged" ? "unchanged" : "patch",
        },
      });
      totalBytes += item.bytes;
      continue;
    }
    if (operation.kind === "rename") {
      if (normalizeKey(operation.to) === key) {
        throw new GodoMasterError("Rename source and target must differ.", { code: "INVALID_INPUT" });
      }
      const targetKey = normalizeKey(operation.to);
      if (seen.has(targetKey)) throw new GodoMasterError(`Duplicate edit path: ${operation.to}`, { code: "WRITE_CONFLICT" });
      seen.add(targetKey);
      const source = await readTextFile(root, operation.path, 1024 * 1024);
      if (source.sha256 !== operation.expectedSha256.toLowerCase()) {
        throw new GodoMasterError(`expectedSha256 does not match current file: ${operation.path}`, {
          code: "WRITE_CONFLICT",
          details: { currentSha256: source.sha256 },
        });
      }
      await planFileSet(root, [{ path: operation.path, content: source.content, expectedSha256: source.sha256 }], true);
      await planFileSet(root, [{ path: operation.to, content: "" }], true);
      await requireExistingParent(root, resolve(root, ...operation.to.split("/")));
      mutations.push({
        kind: "rename",
        path: operation.path,
        targetPath: operation.to,
        content: source.content,
        previousSha256: source.sha256,
        item: {
          kind: "rename",
          path: operation.path,
          targetPath: operation.to,
          action: "rename",
          bytes: Buffer.byteLength(source.content, "utf8"),
          sha256: source.sha256,
          previousSha256: source.sha256,
        },
      });
      continue;
    }
    const source = await validateDeleteable(root, operation.path, "", operation.expectedSha256);
    mutations.push({
      kind: "delete",
      path: operation.path,
      content: source.content,
      previousSha256: source.hash,
      item: {
        kind: "delete",
        path: operation.path,
        action: "delete",
        bytes: Buffer.byteLength(source.content, "utf8"),
        sha256: source.hash,
        previousSha256: source.hash,
      },
    });
  }

  if (dryRun) {
    return {
      root,
      dryRun: true,
      applied: false,
      operations: [...writes.map((write) => write.item), ...mutations.map((mutation) => mutation.item)],
      totalBytes,
      warnings: ["Dry run only; no files were changed."],
    };
  }

  const undo: Array<() => Promise<void>> = [];
  try {
    for (const mutation of mutations) {
      if (mutation.kind === "rename") {
        await rename(resolve(root, ...mutation.path.split("/")), resolve(root, ...mutation.targetPath!.split("/")));
        undo.push(async () => {
          await rename(resolve(root, ...mutation.targetPath!.split("/")), resolve(root, ...mutation.path.split("/")));
        });
      } else {
        const safePath = resolve(root, ...mutation.path.split("/"));
        await rm(safePath, { force: false });
        undo.push(async () => {
          await writeFile(safePath, mutation.content, "utf8");
        });
      }
    }
    if (writes.length === 0) {
      return {
        root,
        dryRun: false,
        applied: true,
        operations: mutations.map((mutation) => mutation.item),
        totalBytes,
        warnings: [],
      };
    }
    const result = await planFileSet(root, writes.map((write) => write.spec), false);
    const writeByPath = new Map(result.files.map((file) => [normalizeKey(file.path), file]));
    return {
      root: result.root,
      dryRun: false,
      applied: true,
      operations: [
        ...writes.map((write) => {
          const actual = writeByPath.get(normalizeKey(write.spec.path));
          return actual ? { ...write.item, ...actual, kind: write.kind } : write.item;
        }),
        ...mutations.map((mutation) => mutation.item),
      ],
      totalBytes,
      warnings: [],
    };
  } catch (error) {
    for (const rollback of undo.reverse()) {
      try {
        await rollback();
      } catch (rollbackError) {
        throw new GodoMasterError("Edit transaction failed and rollback was incomplete.", {
          code: "WRITE_ROLLBACK_FAILED",
          details: { cause: String(rollbackError) },
          cause: error,
        });
      }
    }
    throw error;
  }
}
