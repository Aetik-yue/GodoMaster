import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { planFileSet } from "../src/lib/safe-write.js";

async function root(t: test.TestContext): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "godomaster-write-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

test("safe write creates files atomically and supports dry run", async (t) => {
  const project = await root(t);
  const plan = await planFileSet(project, [{ path: "scripts/main.gd", content: "extends Node\n" }], true);
  assert.equal(plan.dryRun, true);
  assert.equal(plan.files[0]?.action, "create");
  await assert.rejects(() => readFile(join(project, "scripts/main.gd")), /ENOENT/);

  const result = await planFileSet(project, [{ path: "scripts/main.gd", content: "extends Node\n" }]);
  assert.equal(result.files[0]?.action, "create");
  assert.equal(await readFile(join(project, "scripts/main.gd"), "utf8"), "extends Node\n");
});

test("safe write requires expectedSha256 for existing files", async (t) => {
  const project = await root(t);
  await mkdir(join(project, "scripts"));
  const existing = "extends Node\n";
  await writeFile(join(project, "scripts/main.gd"), existing, "utf8");
  await assert.rejects(
    () => planFileSet(project, [{ path: "scripts/main.gd", content: "extends Node2D\n" }]),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
  await assert.rejects(
    () => planFileSet(project, [{ path: "scripts/main.gd", content: "extends Node2D\n", expectedSha256: "0".repeat(64) }]),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
  const result = await planFileSet(project, [{
    path: "scripts/main.gd",
    content: "extends Node2D\n",
    expectedSha256: sha(existing),
  }]);
  assert.equal(result.files[0]?.action, "overwrite");
  assert.equal(await readFile(join(project, "scripts/main.gd"), "utf8"), "extends Node2D\n");
});

test("safe write rejects traversal, protected paths, and unsupported extensions", async (t) => {
  const project = await root(t);
  for (const path of ["../outside.gd", "scripts/../../outside.gd", "/absolute.gd", ".git/config", ".godot/x.gd", ".env.local", "image.png"]) {
    await assert.rejects(
      () => planFileSet(project, [{ path, content: "x" }]),
      (error: unknown) => ["PATH_FORBIDDEN", "INVALID_INPUT"].includes((error as { code?: string }).code ?? ""),
      path,
    );
  }
});

test("safe write rejects a symlinked parent", async (t) => {
  const project = await root(t);
  const outside = await root(t);
  try {
    await symlink(outside, join(project, "linked"), process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EPERM") {
      t.skip("Symlink creation is not permitted.");
      return;
    }
    throw error;
  }
  await assert.rejects(
    () => planFileSet(project, [{ path: "linked/main.gd", content: "x" }]),
    (error: unknown) => (error as { code?: string }).code === "PATH_FORBIDDEN",
  );
});

test("safe write validates the whole batch before touching disk", async (t) => {
  const project = await root(t);
  await mkdir(join(project, "scripts"));
  await writeFile(join(project, "scripts/existing.gd"), "old", "utf8");
  await assert.rejects(
    () => planFileSet(project, [
      { path: "scripts/new.gd", content: "new" },
      { path: "scripts/existing.gd", content: "changed" },
    ]),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
  await assert.rejects(() => lstat(join(project, "scripts/new.gd")), /ENOENT/);
});

test("safe write rolls back earlier files when a later write fails", async (t) => {
  const project = await root(t);
  await assert.rejects(
    () => planFileSet(project, [
      { path: "scripts/a.gd", content: "first" },
      { path: "scripts/a.gd/b.gd", content: "second" },
    ]),
    (error: unknown) => (error as { code?: string }).code === "INVALID_INPUT",
  );
  await assert.rejects(() => lstat(join(project, "scripts/a.gd")), /ENOENT/);
  await assert.rejects(() => lstat(join(project, "scripts")), /ENOENT/);
});

test("safe write enforces file, file-count, and batch-size limits", async (t) => {
  const project = await root(t);
  await assert.rejects(
    () => planFileSet(project, [{ path: "large.gd", content: "x".repeat(512 * 1024 + 1) }]),
    (error: unknown) => (error as { code?: string }).code === "WRITE_LIMIT_EXCEEDED",
  );
  await assert.rejects(
    () => planFileSet(project, Array.from({ length: 21 }, (_, index) => ({
      path: `scripts/file_${index}.gd`,
      content: "extends Node\n",
    }))),
    (error: unknown) => (error as { code?: string }).code === "WRITE_LIMIT_EXCEEDED",
  );
});
