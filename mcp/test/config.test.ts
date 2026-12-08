import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { resolveConfig, resolveProjectRoot, type ServerConfig } from "../src/config.js";

async function makeDirectory(t: test.TestContext, prefix: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test("resolveProjectRoot keeps explicit paths inside the configured project sandbox", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-root-");
  const inside = join(root, "inside");
  const outside = await makeDirectory(t, "godomaster-config-outside-");
  await mkdir(inside);
  const config: ServerConfig = {
    skillRoot: root,
    projectRoot: root,
    allowProjectRootOverride: false,
    allowUnconfiguredProjectRoot: false,
    writesEnabled: false,
    processLaunchEnabled: false,
    engineExecutionEnabled: false,
    editorBridgeEnabled: false,
    editorBridgeHost: "127.0.0.1",
    editorBridgePort: 9876,
    editorBridgeToken: null,
    godotPath: null,
  };

  assert.equal(resolveProjectRoot(undefined, config), realpathSync(root));
  assert.equal(resolveProjectRoot(inside, config), realpathSync(inside));
  assert.throws(
    () => resolveProjectRoot(outside, config),
    /Project root escapes GODOMASTER_PROJECT_ROOT/,
  );
  assert.throws(
    () => resolveProjectRoot("relative/project", config),
    /Project root must be an absolute path/,
  );
});

test("resolveProjectRoot allows an explicit outside path only when override is enabled", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-root-");
  const outside = await makeDirectory(t, "godomaster-config-outside-");
  const config: ServerConfig = {
    skillRoot: root,
    projectRoot: root,
    allowProjectRootOverride: true,
    allowUnconfiguredProjectRoot: false,
    writesEnabled: false,
    processLaunchEnabled: false,
    engineExecutionEnabled: false,
    editorBridgeEnabled: false,
    editorBridgeHost: "127.0.0.1",
    editorBridgePort: 9876,
    editorBridgeToken: null,
    godotPath: null,
  };

  assert.equal(resolveProjectRoot(outside, config), realpathSync(outside));
});

test("resolveConfig validates absolute directories and Godot executable files", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-paths-");
  const godot = join(root, "Godot.exe");
  await writeFile(godot, "fake godot");
  const env = {
    GODOMASTER_SKILL_ROOT: root,
    GODOMASTER_PROJECT_ROOT: root,
    GODOMASTER_GODOT_PATH: godot,
  };

  assert.equal(resolveConfig(env).godotPath, realpathSync(godot));
  assert.throws(
    () => resolveConfig({ ...env, GODOMASTER_SKILL_ROOT: "relative/skill" }),
    /must be an absolute path/,
  );
  assert.throws(
    () => resolveConfig({ ...env, GODOMASTER_GODOT_PATH: root }),
    /is not a file/,
  );
});

test("resolveProjectRoot fails closed without a configured sandbox unless explicitly enabled", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-unconfigured-");
  const config: ServerConfig = {
    skillRoot: root,
    projectRoot: null,
    allowProjectRootOverride: false,
    allowUnconfiguredProjectRoot: false,
    writesEnabled: false,
    processLaunchEnabled: false,
    engineExecutionEnabled: false,
    editorBridgeEnabled: false,
    editorBridgeHost: "127.0.0.1",
    editorBridgePort: 9876,
    editorBridgeToken: null,
    godotPath: null,
  };
  assert.throws(() => resolveProjectRoot(root, config), /Explicit project roots are disabled/);
  assert.equal(
    resolveProjectRoot(root, { ...config, allowUnconfiguredProjectRoot: true }),
    realpathSync(root),
  );
  assert.equal(resolveConfig({
    GODOMASTER_SKILL_ROOT: root,
    GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT: "1",
  }).allowUnconfiguredProjectRoot, true);
});

test("Windows namespace project roots are rejected before filesystem access", { skip: process.platform !== "win32" }, async (t) => {
  const root = await makeDirectory(t, "godomaster-config-namespace-");
  const config: ServerConfig = {
    skillRoot: root,
    projectRoot: null,
    allowProjectRootOverride: false,
    allowUnconfiguredProjectRoot: true,
    writesEnabled: false,
    processLaunchEnabled: false,
    engineExecutionEnabled: false,
    editorBridgeEnabled: false,
    editorBridgeHost: "127.0.0.1",
    editorBridgePort: 9876,
    editorBridgeToken: null,
    godotPath: null,
  };
  for (const path of ["\\\\server\\share", "//server/share", "\\\\?\\C:\\project", "//?/C:/project"]) {
    assert.throws(() => resolveProjectRoot(path, config), /UNC and Windows device namespace/);
  }
});

test("resolveConfig enables project-root override only for the explicit 1 switch", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-env-");
  const env = {
    GODOMASTER_SKILL_ROOT: root,
    GODOMASTER_PROJECT_ROOT: root,
  };

  assert.equal(resolveConfig(env).allowProjectRootOverride, false);
  assert.equal(
    resolveConfig({ ...env, GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE: "true" }).allowProjectRootOverride,
    false,
  );
  assert.equal(
    resolveConfig({ ...env, GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE: "1" }).allowProjectRootOverride,
    true,
  );
});

test("resolveConfig gates writes, engine execution, and process launch behind explicit 1 switches", async (t) => {
  const root = await makeDirectory(t, "godomaster-config-gates-");
  const env = {
    GODOMASTER_SKILL_ROOT: root,
    GODOMASTER_PROJECT_ROOT: root,
  };

  const defaults = resolveConfig(env);
  assert.equal(defaults.writesEnabled, false);
  assert.equal(defaults.processLaunchEnabled, false);
  assert.equal(defaults.engineExecutionEnabled, false);
  assert.equal(defaults.editorBridgeEnabled, false);
  assert.equal(resolveConfig({ ...env, GODOMASTER_ENABLE_WRITES: "true" }).writesEnabled, false);
  assert.equal(resolveConfig({ ...env, GODOMASTER_ENABLE_PROCESS_LAUNCH: "yes" }).processLaunchEnabled, false);
  assert.equal(resolveConfig({ ...env, GODOMASTER_ENABLE_ENGINE_EXECUTION: "yes" }).engineExecutionEnabled, false);
  assert.equal(resolveConfig({ ...env, GODOMASTER_ENABLE_EDITOR_BRIDGE: "true" }).editorBridgeEnabled, false);

  const enabled = resolveConfig({
    ...env,
    GODOMASTER_ENABLE_WRITES: "1",
    GODOMASTER_ENABLE_PROCESS_LAUNCH: "1",
    GODOMASTER_ENABLE_ENGINE_EXECUTION: "1",
    GODOMASTER_ENABLE_EDITOR_BRIDGE: "1",
  });
  assert.equal(enabled.writesEnabled, true);
  assert.equal(enabled.processLaunchEnabled, true);
  assert.equal(enabled.engineExecutionEnabled, true);
  assert.equal(enabled.editorBridgeEnabled, true);
  assert.equal(enabled.editorBridgeHost, "127.0.0.1");
  assert.equal(enabled.editorBridgePort, 9876);

  assert.throws(
    () => resolveConfig({ ...env, GODOMASTER_EDITOR_BRIDGE_HOST: "0.0.0.0" }),
    (error: unknown) => (error as { code?: string }).code === "INVALID_INPUT",
  );
  assert.throws(
    () => resolveConfig({ ...env, GODOMASTER_EDITOR_BRIDGE_PORT: "70000" }),
    (error: unknown) => (error as { code?: string }).code === "INVALID_INPUT",
  );

  assert.throws(
    () => resolveConfig({ GODOMASTER_SKILL_ROOT: root, GODOMASTER_ENABLE_WRITES: "1" }),
    (error: unknown) => (error as { code?: string }).code === "PROJECT_ROOT_REQUIRED",
  );
  assert.throws(
    () => resolveConfig({ GODOMASTER_SKILL_ROOT: root, GODOMASTER_ENABLE_PROCESS_LAUNCH: "1" }),
    (error: unknown) => (error as { code?: string }).code === "PROJECT_ROOT_REQUIRED",
  );
  assert.throws(
    () => resolveConfig({ GODOMASTER_SKILL_ROOT: root, GODOMASTER_ENABLE_ENGINE_EXECUTION: "1" }),
    (error: unknown) => (error as { code?: string }).code === "PROJECT_ROOT_REQUIRED",
  );
  assert.throws(
    () => resolveConfig({ GODOMASTER_SKILL_ROOT: root, GODOMASTER_ENABLE_EDITOR_BRIDGE: "1" }),
    (error: unknown) => (error as { code?: string }).code === "PROJECT_ROOT_REQUIRED",
  );
});
