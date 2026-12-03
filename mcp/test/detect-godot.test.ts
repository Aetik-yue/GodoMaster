import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { detectGodot, type DetectGodotContext } from "../src/godot/detect-context.js";
import { buildIndex } from "../src/index/build-index.js";
import { createGodotVersionProvider } from "../src/godot/version-provider.js";
import type { SkillIndex } from "../src/types.js";
import { createKnowledgeFixture } from "./knowledge/helpers.test.js";

async function fixture(t: test.TestContext): Promise<{
  projectRoot: string;
  binary: string;
  index: SkillIndex;
}> {
  const knowledge = await createKnowledgeFixture();
  t.after(knowledge.cleanup);
  const index = await buildIndex(knowledge.root);
  const root = await mkdtemp(join(tmpdir(), "godomaster-detect-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const projectRoot = join(root, "project");
  const external = join(root, "external");
  await mkdir(projectRoot);
  await mkdir(external);
  const binary = join(external, "Godot.exe");
  await writeFile(binary, "fake executable");
  return { projectRoot, binary, index };
}

function successfulRunner(output = "4.4.1.stable.official.954a8f2e6\n") {
  return createGodotVersionProvider(async () => ({
    stdout: output,
    stderr: "",
    exitCode: 0,
    timedOut: false,
    outputTruncated: false,
    error: null,
  }));
}

test("detectGodot reports project settings and detected engine without executing project code or writing files", async (t) => {
  const { projectRoot, binary, index } = await fixture(t);
  const projectConfig = `config_version=5

[application]
config/features=PackedStringArray("4.4", "GL Compatibility")

[rendering]
renderer/rendering_method="gl_compatibility"
`;
  await writeFile(join(projectRoot, "project.godot"), projectConfig, "utf8");
  const context: DetectGodotContext = {
    projectRoot,
    godotPath: binary,
    index,
    versionProvider: successfulRunner(),
  };

  const result = await detectGodot({}, context);
  assert.deepEqual(result.project, {
    configVersion: 5,
    minimumEngineVersion: "4.4",
    renderer: "gl_compatibility",
  });
  assert.equal(result.engine.status, "detected");
  assert.equal(result.engine.source, "configured_executable");
  assert.equal(result.engine.exactVersion, "4.4.1");
  assert.equal(result.engine.normalizedVersion, "4.4.1");
  assert.equal(result.engine.raw, "4.4.1.stable.official.954a8f2e6");
  assert.equal(result.engine.rawVersion, result.engine.raw);
  assert.equal(result.engine.prerelease, false);
  assert.equal(result.engine.executablePath, realpathSync(binary));
  assert.deepEqual(result.engine.probeArgv, ["--version"]);
  assert.equal(result.engine.godotInvoked, true);
  assert.equal(result.versionInfo.requestedEngineVersion, "4.4.1");
  assert.equal(result.versionInfo.documentationRange.requestedWithinRange, true);
  assert.equal(result.projectCodeExecuted, false);
  assert.equal(result.projectFilesWrittenByServer, false);
  assert.equal(await readFile(join(projectRoot, "project.godot"), "utf8"), projectConfig);
});

test("detectGodot can probe the configured engine without a project root", async (t) => {
  const { binary, index } = await fixture(t);
  const context: DetectGodotContext = {
    projectRoot: null,
    godotPath: binary,
    index,
    versionProvider: successfulRunner("4.7.2.stable.steam.ed1daf0bf\n"),
  };

  const result = await detectGodot({}, context);
  assert.equal(result.engine.status, "detected");
  assert.equal(result.engine.exactVersion, "4.7.2");
  assert.equal(result.project.configVersion, null);
  assert.equal(result.versionInfo.requestedEngineVersion, "4.7.2");
  assert.ok(result.warnings.some((warning) => warning.includes("No project root")));
});

test("detectGodot rejects binary and oversized project configuration files", async (t) => {
  const { projectRoot, binary, index } = await fixture(t);
  const context: DetectGodotContext = {
    projectRoot,
    godotPath: binary,
    index,
    versionProvider: successfulRunner(),
  };
  const configPath = join(projectRoot, "project.godot");

  await writeFile(configPath, Buffer.from([0, 1, 2, 3]));
  await assert.rejects(() => detectGodot({}, context), /Binary files/);

  await writeFile(configPath, Buffer.alloc(1024 * 1024 + 1, 0x41));
  await assert.rejects(() => detectGodot({}, context), /exceeds the 1048576-byte limit/);
});

test("detectGodot rejects a project configuration symlink outside the project root", async (t) => {
  const { projectRoot, binary, index } = await fixture(t);
  const outside = await mkdtemp(join(tmpdir(), "godomaster-detect-outside-"));
  t.after(() => rm(outside, { recursive: true, force: true }));
  const outsideConfig = join(outside, "project.godot");
  await writeFile(outsideConfig, "config_version=5\n");
  try {
    await symlink(outsideConfig, join(projectRoot, "project.godot"), "file");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EPERM") {
      t.skip("Symlink creation is not permitted for this user.");
      return;
    }
    throw error;
  }
  const context: DetectGodotContext = {
    projectRoot,
    godotPath: binary,
    index,
    versionProvider: successfulRunner(),
  };
  await assert.rejects(() => detectGodot({}, context), /escapes the allowed root/);
});

test("detectGodot manual version skips the configured executable and marks prereleases unstable", async (t) => {
  const { projectRoot, binary, index } = await fixture(t);
  await writeFile(join(projectRoot, "project.godot"), 'config_version=5\n[application]\nconfig/features=PackedStringArray("4.5")\n');
  let providerCalls = 0;
  const context: DetectGodotContext = {
    projectRoot,
    godotPath: binary,
    index,
    versionProvider: async () => {
      providerCalls += 1;
      throw new Error("manual detection must not invoke the provider");
    },
  };

  const result = await detectGodot({ engineVersion: "4.5.dev1" }, context);
  assert.equal(providerCalls, 0);
  assert.equal(result.engine.status, "manual");
  assert.equal(result.engine.source, "user_supplied");
  assert.equal(result.engine.exactVersion, "4.5");
  assert.equal(result.engine.raw, "4.5.dev1");
  assert.equal(result.engine.prerelease, true);
  assert.equal(result.engine.godotInvoked, false);
  assert.equal(result.versionInfo.requestedEngineVersion, "4.5.dev1");
  const storage = result.versionInfo.capabilities.find((capability) => capability.id === "export-storage");
  assert.equal(storage?.supported, false);
  assert.ok(result.warnings.some((warning) => warning.includes("prerelease")));
  assert.ok(result.warnings.some((warning) => warning.includes("does not satisfy project.godot minimum")));
});

test("detectGodot reports not_configured without starting Godot and handles missing project.godot", async (t) => {
  const { projectRoot, index } = await fixture(t);
  let calls = 0;
  const result = await detectGodot({}, {
    projectRoot,
    godotPath: null,
    index,
    versionProvider: async () => {
      calls += 1;
      throw new Error("must not run");
    },
  });
  assert.equal(calls, 0);
  assert.equal(result.engine.status, "not_configured");
  assert.equal(result.engine.source, "none");
  assert.equal(result.engine.godotInvoked, false);
  assert.deepEqual(result.project, {
    configVersion: null,
    minimumEngineVersion: null,
    renderer: null,
  });
  assert.equal(result.versionInfo.requestedEngineVersion, null);
  assert.ok(result.warnings.some((warning) => warning.includes("project.godot was not found")));
});

test("detectGodot refuses a configured executable inside the project root", async (t) => {
  const { projectRoot, index } = await fixture(t);
  await writeFile(join(projectRoot, "project.godot"), "config_version=5\n");
  const inside = join(projectRoot, "Godot.exe");
  await writeFile(inside, "project-controlled executable");
  const result = await detectGodot({}, {
    projectRoot,
    godotPath: inside,
    index,
    versionProvider: successfulRunner(),
  });
  assert.equal(result.engine.status, "error");
  assert.equal(result.engine.godotInvoked, false);
  assert.ok(result.warnings.some((warning) => warning.includes("inside the project root")));
});

test("detectGodot validates manual versions and project root paths", async (t) => {
  const { projectRoot, index } = await fixture(t);
  const malformed = await detectGodot(
    { engineVersion: "not-a-version" },
    { projectRoot, godotPath: null, index },
  );
  assert.equal(malformed.engine.status, "invalid_output");
  assert.equal(malformed.engine.source, "user_supplied");
  assert.equal(malformed.engine.godotInvoked, false);

  await assert.rejects(
    detectGodot({ projectRoot: "relative/project" }, { projectRoot, godotPath: null, index }),
    /absolute path/,
  );
});
