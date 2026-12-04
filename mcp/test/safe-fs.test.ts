import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readTextFile, resolveSafePath, SafeFsError, walkTextFiles } from "../src/lib/safe-fs.js";

test("safe filesystem rejects traversal, blocked paths, and binary files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "godomaster-safe-fs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, ".git"));
  await mkdir(join(root, "scripts"));
  await writeFile(join(root, "scripts", "ok.gd"), "extends Node\n");
  await writeFile(join(root, "binary.dat"), Buffer.from([0, 1, 2, 3]));

  await assert.rejects(() => resolveSafePath(root, "../outside.gd"), SafeFsError);
  await assert.rejects(() => resolveSafePath(root, ".git/config"), SafeFsError);
  await assert.rejects(() => readTextFile(root, "binary.dat", 1024), SafeFsError);

  const text = await readTextFile(root, "scripts/ok.gd", 1024);
  assert.match(text.content, /extends Node/);
  assert.equal(text.sha256.length, 64);

  const walked = await walkTextFiles(root, { maxFiles: 100, extensions: new Set(["gd"]) });
  assert.equal(walked.files.length, 1);
  assert.ok(walked.skipped >= 1);
});

test("walkTextFiles distinguishes an exact limit from real truncation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "godomaster-safe-limit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "a.gd"), "extends Node\n");
  await writeFile(join(root, "b.gd"), "extends Node\n");

  const exact = await walkTextFiles(root, { maxFiles: 2, extensions: new Set(["gd"]) });
  assert.equal(exact.files.length, 2);
  assert.equal(exact.truncated, false);

  await writeFile(join(root, "c.gd"), "extends Node\n");
  const over = await walkTextFiles(root, { maxFiles: 2, extensions: new Set(["gd"]) });
  assert.equal(over.files.length, 2);
  assert.equal(over.truncated, true);
});

test("safe filesystem rejects symlink escapes when the platform permits symlinks", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "godomaster-safe-link-"));
  const outside = await mkdtemp(join(tmpdir(), "godomaster-safe-outside-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "secret.txt"), "secret");
  try {
    await symlink(outside, join(root, "escape"), "junction");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EPERM") {
      t.skip("Symlink creation is not permitted for this user.");
      return;
    }
    throw error;
  }
  await assert.rejects(() => resolveSafePath(root, "escape/secret.txt"), SafeFsError);
});

test("safe filesystem blocks mixed-case protected segments on every platform", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "godomaster-safe-case-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, ".GIT"));
  await mkdir(join(root, ".GoDot"));
  await mkdir(join(root, "NODE_MODULES"));
  await writeFile(join(root, ".GIT", "blocked.gd"), "extends Node\n");
  await writeFile(join(root, ".GoDot", "blocked.gd"), "extends Node\n");
  await writeFile(join(root, "NODE_MODULES", "blocked.gd"), "extends Node\n");
  await writeFile(join(root, ".ENV.local.gd"), "extends Node\n");
  await writeFile(join(root, "allowed.gd"), "extends Node\n");

  await assert.rejects(
    () => resolveSafePath(root, ".GIT/blocked.gd"),
    (error) => error instanceof SafeFsError && error.code === "PATH_FORBIDDEN",
  );
  await assert.rejects(() => resolveSafePath(root, ".GoDot/blocked.gd"), SafeFsError);
  await assert.rejects(() => resolveSafePath(root, "NODE_MODULES/blocked.gd"), SafeFsError);
  await assert.rejects(() => resolveSafePath(root, ".ENV.local.gd"), SafeFsError);

  const walked = await walkTextFiles(root, { maxFiles: 100, extensions: new Set(["gd"]) });
  assert.deepEqual(walked.files.map((path) => path.split(/[\\/]/).at(-1)), ["allowed.gd"]);
  assert.ok(walked.skipped >= 4);
});
