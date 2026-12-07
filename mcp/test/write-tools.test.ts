import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createProject } from "../src/tools/create-project.js";
import { readProjectFile } from "../src/tools/read-project-file.js";
import { writeCode } from "../src/tools/write-code.js";

async function root(t: test.TestContext): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "godomaster-project-"));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test("createProject scaffolds a minimal Godot project in a new directory", async (t) => {
  const parent = await root(t);
  const projectRoot = join(parent, "sample game");
  const output = await createProject({
    projectRoot,
    projectName: "Sample Game",
    renderer: "forward_plus",
    engineVersion: "4.4",
  }, parent, true);
  assert.equal(output.applied, true);
  assert.equal(output.dryRun, false);
  assert.equal(output.project.mainScene, "res://scenes/main.tscn");
  assert.ok(output.files.every((file) => file.action === "create"));
  assert.match(await readFile(join(projectRoot, "project.godot"), "utf8"), /run\/main_scene="res:\/\/scenes\/main\.tscn"/);
  assert.match(await readFile(join(projectRoot, "scenes/main.tscn"), "utf8"), /^\[gd_scene load_steps=2 format=3\]/);
});

test("createProject dry-run and disabled/non-empty protections", async (t) => {
  const parent = await root(t);
  const projectRoot = join(parent, "project");
  const dry = await createProject({
    projectRoot,
    projectName: "Dry",
    renderer: "gl_compatibility",
    engineVersion: "4.4",
    dryRun: true,
  }, parent, true);
  assert.equal(dry.applied, false);
  assert.equal(dry.dryRun, true);
  await assert.rejects(() => readFile(join(projectRoot, "project.godot")), /ENOENT/);

  await assert.rejects(
    () => createProject({ projectName: "Disabled", renderer: "mobile", engineVersion: "4.4" }, parent, false),
    (error: unknown) => (error as { code?: string }).code === "WRITES_DISABLED",
  );

  const nonEmpty = join(parent, "non-empty");
  await mkdir(nonEmpty);
  await writeFile(join(nonEmpty, "keep.txt"), "keep", "utf8");
  await assert.rejects(
    () => createProject({ projectRoot: nonEmpty, projectName: "Bad", renderer: "mobile", engineVersion: "4.4" }, parent, true),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
  await assert.rejects(
    () => createProject({
      projectRoot: join(parent, ".git", "new"),
      projectName: "Blocked",
      renderer: "mobile",
      engineVersion: "4.4",
      dryRun: true,
    }, parent, true),
    (error: unknown) => (error as { code?: string }).code === "PATH_FORBIDDEN",
  );
});

test("writeCode and readProjectFile round-trip with hashes and line pagination", async (t) => {
  const project = await root(t);
  const written = await writeCode(project, {
    files: [{ path: "scripts/player.gd", content: "extends Node\n\nvar health := 10\n" }],
  }, true);
  assert.equal(written.applied, true);
  const read = await readProjectFile(project, { path: "scripts/player.gd", limit: 2 });
  assert.equal(read.lineStart, 1);
  assert.equal(read.lineEnd, 2);
  assert.equal(read.content, "extends Node\n");
  assert.equal(read.nextOffset, 2);
  assert.equal(read.sourceContentHash, written.files[0]?.sha256);

  const overwritten = await writeCode(project, {
    files: [{ path: "scripts/player.gd", content: "extends Node2D\n", expectedSha256: read.sourceContentHash }],
  }, true);
  assert.equal(overwritten.files[0]?.action, "overwrite");
  assert.equal((await readProjectFile(project, { path: "res://scripts/player.gd" })).content, "extends Node2D\n");
});

test("createProject rejects a symlinked parent that escapes the configured root", async (t) => {
  const configured = await root(t);
  const outside = await root(t);
  try {
    await symlink(outside, join(configured, "linked"), process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EPERM") {
      t.skip("Symlink creation is not permitted.");
      return;
    }
    throw error;
  }
  await assert.rejects(
    () => createProject({
      projectRoot: join(configured, "linked", "escape"),
      projectName: "Escape",
      renderer: "mobile",
      engineVersion: "4.4",
    }, configured, true),
    (error: unknown) => (error as { code?: string }).code === "PATH_FORBIDDEN",
  );
});
