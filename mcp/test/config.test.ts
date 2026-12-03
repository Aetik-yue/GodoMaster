import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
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
  };

  assert.equal(resolveProjectRoot(outside, config), realpathSync(outside));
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
