import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { editFiles } from "../src/lib/safe-edit.js";

const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

async function fixture(t: test.TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-edit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "scripts"));
  await writeFile(join(root, "scripts/a.gd"), "extends Node\n\nvar health := 10\n");
  await writeFile(join(root, "scripts/b.gd"), "extends Node2D\n");
  await writeFile(join(root, "scripts/old.gd"), "extends Resource\n");
  return root;
}

test("editFiles patches, renames, and deletes files transactionally", async (t) => {
  const root = await fixture(t);
  const a = await readFile(join(root, "scripts/a.gd"), "utf8");
  const old = await readFile(join(root, "scripts/old.gd"), "utf8");
  const b = await readFile(join(root, "scripts/b.gd"), "utf8");
  const result = await editFiles(root, [
    { kind: "patch", path: "scripts/a.gd", expectedSha256: sha(a), replacements: [{ oldText: "health := 10", newText: "health := 20" }] },
    { kind: "rename", path: "scripts/old.gd", to: "scripts/new.gd", expectedSha256: sha(old) },
    { kind: "delete", path: "scripts/b.gd", expectedSha256: sha(b) },
  ]);
  assert.equal(result.applied, true);
  assert.match(await readFile(join(root, "scripts/a.gd"), "utf8"), /health := 20/);
  assert.match(await readFile(join(root, "scripts/new.gd"), "utf8"), /extends Resource/);
  await assert.rejects(() => readFile(join(root, "scripts/old.gd")), /ENOENT/);
  await assert.rejects(() => readFile(join(root, "scripts/b.gd")), /ENOENT/);
});

test("editFiles dry-run does not mutate and rejects stale hashes", async (t) => {
  const root = await fixture(t);
  const a = await readFile(join(root, "scripts/a.gd"), "utf8");
  const dry = await editFiles(root, [
    { kind: "patch", path: "scripts/a.gd", expectedSha256: sha(a), replacements: [{ oldText: "health := 10", newText: "health := 20" }] },
    { kind: "delete", path: "scripts/b.gd", expectedSha256: sha(await readFile(join(root, "scripts/b.gd"), "utf8")) },
  ], true);
  assert.equal(dry.applied, false);
  assert.match(await readFile(join(root, "scripts/a.gd"), "utf8"), /health := 10/);
  await assert.rejects(
    () => editFiles(root, [{ kind: "patch", path: "scripts/a.gd", expectedSha256: "0".repeat(64), replacements: [{ oldText: "health := 10", newText: "health := 20" }] }]),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
});

test("editFiles rolls back earlier rename when a later write fails", async (t) => {
  const root = await fixture(t);
  const a = await readFile(join(root, "scripts/a.gd"), "utf8");
  await assert.rejects(
    () => editFiles(root, [
      { kind: "rename", path: "scripts/a.gd", to: "scripts/moved.gd", expectedSha256: sha(a) },
      { kind: "write", path: "scripts/moved.gd/child.gd", content: "extends Node\n" },
    ]),
    (error: unknown) => (error as { code?: string }).code === "INVALID_INPUT",
  );
  assert.equal(await readFile(join(root, "scripts/a.gd"), "utf8"), a);
  await assert.rejects(() => readFile(join(root, "scripts/moved.gd")), /ENOENT/);
});
