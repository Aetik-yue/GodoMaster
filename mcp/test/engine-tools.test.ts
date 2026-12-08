import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runTests } from "../src/tools/run-tests.js";
import { validateProject } from "../src/tools/validate-project.js";
import type { GodotCommandResult, GodotCommandRunOptions } from "../src/godot/process-runner.js";

async function fixture(t: test.TestContext): Promise<{ project: string; executable: string }> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-engine-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "project");
  const executable = join(root, "Godot.exe");
  await mkdir(join(project, "scripts"), { recursive: true });
  await mkdir(join(project, "tests"), { recursive: true });
  await mkdir(join(project, "addons/gdUnit4/bin"), { recursive: true });
  await writeFile(join(project, "project.godot"), "config_version=5\n");
  await writeFile(join(project, "scripts/main.gd"), "extends Node\n");
  await writeFile(join(project, "tests/custom_runner.gd"), "extends SceneTree\n");
  await writeFile(join(project, "addons/gdUnit4/bin/GdUnitCmdTool.gd"), "extends SceneTree\n");
  await writeFile(executable, "fake", "utf8");
  if (process.platform !== "win32") await chmod(executable, 0o755);
  return { project, executable };
}

function runnerCapturing(captured: { options?: GodotCommandRunOptions }, result: GodotCommandResult) {
  return async (_executable: string, options: GodotCommandRunOptions): Promise<GodotCommandResult> => {
    captured.options = options;
    return result;
  };
}

const success: GodotCommandResult = {
  stdout: "Ok\n",
  stderr: "",
  exitCode: 0,
  signal: null,
  timedOut: false,
  outputTruncated: false,
  durationMs: 12,
  error: null,
};

test("validateProject uses fixed import and script argv and reports structured results", async (t) => {
  const { project, executable } = await fixture(t);
  const disabled = validateProject(project, { mode: "import" }, {
    godotPath: executable,
    engineExecutionEnabled: false,
  });
  await assert.rejects(disabled, (error: unknown) => (error as { code?: string }).code === "ENGINE_EXECUTION_DISABLED");

  const captured: { options?: GodotCommandRunOptions } = {};
  const imported = await validateProject(project, { mode: "import" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: runnerCapturing(captured, success),
  });
  assert.deepEqual(captured.options?.argv, ["--headless", "--path", project, "--editor", "--quit"]);
  assert.equal(imported.success, true);
  assert.equal(imported.validationLevel, "import");
  assert.equal(imported.projectCodeMayExecute, true);

  const scriptCaptured: { options?: GodotCommandRunOptions } = {};
  const parsed = await validateProject(project, { mode: "script", scriptPath: "res://scripts/main.gd" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: runnerCapturing(scriptCaptured, success),
  });
  assert.deepEqual(scriptCaptured.options?.argv, [
    "--headless",
    "--path",
    project,
    "--check-only",
    "--script",
    "res://scripts/main.gd",
  ]);
  assert.equal(parsed.validationLevel, "parse");
  assert.equal(parsed.scriptPath, "res://scripts/main.gd");
});

test("validateProject reports nonzero and timeout outcomes without pretending success", async (t) => {
  const { project, executable } = await fixture(t);
  const failed = await validateProject(project, { mode: "import" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: async () => ({ ...success, exitCode: 2, stdout: "", stderr: "parse error" }),
  });
  assert.equal(failed.success, false);
  assert.equal(failed.status, "failed");
  assert.equal(failed.stderr, "parse error");

  const timedOut = await validateProject(project, { mode: "import" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: async () => ({ ...success, exitCode: null, timedOut: true }),
  });
  assert.equal(timedOut.success, false);
  assert.equal(timedOut.status, "timeout");
});

test("runTests supports GdUnit4 and custom fixed entrypoints", async (t) => {
  const { project, executable } = await fixture(t);
  const gdunitCaptured: { options?: GodotCommandRunOptions } = {};
  const gdunit = await runTests(project, { runner: "gdunit4", testRoot: "res://tests" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: runnerCapturing(gdunitCaptured, success),
  });
  assert.deepEqual(gdunitCaptured.options?.argv, [
    "--headless",
    "--path",
    project,
    "--script",
    "res://addons/gdUnit4/bin/GdUnitCmdTool.gd",
    "-a",
    "res://tests",
  ]);
  assert.equal(gdunit.success, true);

  const customCaptured: { options?: GodotCommandRunOptions } = {};
  const custom = await runTests(project, { runner: "custom", scriptPath: "tests/custom_runner.gd" }, {
    godotPath: executable,
    engineExecutionEnabled: true,
    runner: runnerCapturing(customCaptured, { ...success, exitCode: 1, stderr: "1 test failed" }),
  });
  assert.deepEqual(customCaptured.options?.argv, [
    "--headless",
    "--path",
    project,
    "--script",
    "res://tests/custom_runner.gd",
  ]);
  assert.equal(custom.success, false);
  assert.equal(custom.status, "failed");
});

test("runTests fails closed for missing GdUnit4 entry and disabled execution", async (t) => {
  const { project, executable } = await fixture(t);
  await rm(join(project, "addons/gdUnit4/bin/GdUnitCmdTool.gd"));
  await assert.rejects(
    () => runTests(project, { runner: "gdunit4" }, { godotPath: executable, engineExecutionEnabled: true }),
    (error: unknown) => (error as { code?: string }).code === "TEST_RUNNER_NOT_FOUND",
  );
  await assert.rejects(
    () => runTests(project, { runner: "custom", scriptPath: "tests/custom_runner.gd" }, {
      godotPath: executable,
      engineExecutionEnabled: false,
    }),
    (error: unknown) => (error as { code?: string }).code === "ENGINE_EXECUTION_DISABLED",
  );
});
