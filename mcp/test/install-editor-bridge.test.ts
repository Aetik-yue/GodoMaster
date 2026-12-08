import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { installEditorBridge } from "../src/tools/install-editor-bridge.js";

async function project(t: test.TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-editor-install-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  return root;
}

test("installEditorBridge writes bundled addon and enables project plugin", async (t) => {
  const root = await project(t);
  const result = await installEditorBridge(root, {}, true);
  assert.equal(result.applied, true);
  assert.equal(result.pluginPath, "res://addons/godomaster_editor/plugin.cfg");
  assert.match(await readFile(join(root, "project.godot"), "utf8"), /addons\/godomaster_editor\/plugin\.cfg/);
  assert.match(await readFile(join(root, "addons/godomaster_editor/plugin.gd"), "utf8"), /extends EditorPlugin/);
  assert.ok(result.files.some((file) => file.path === "addons/godomaster_editor/plugin.cfg" && file.action === "create"));
});

test("installEditorBridge dry-run and disabled/duplicate protections", async (t) => {
  const root = await project(t);
  const dry = await installEditorBridge(root, { dryRun: true }, true);
  assert.equal(dry.applied, false);
  await assert.rejects(() => readFile(join(root, "addons/godomaster_editor/plugin.cfg")), /ENOENT/);

  await assert.rejects(
    () => installEditorBridge(root, {}, false),
    (error: unknown) => (error as { code?: string }).code === "WRITES_DISABLED",
  );
  await installEditorBridge(root, {}, true);
  await assert.rejects(
    () => installEditorBridge(root, {}, true),
    (error: unknown) => (error as { code?: string }).code === "WRITE_CONFLICT",
  );
});
