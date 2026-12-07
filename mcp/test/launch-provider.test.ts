import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  buildGodotLaunchArgv,
  buildGodotLaunchEnvironment,
  launchGodot,
  type GodotLaunchRunOptions,
} from "../src/godot/launch-provider.js";

async function fixture(t: test.TestContext): Promise<{ project: string; executable: string }> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-launch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "project");
  const executable = join(root, "Godot.exe");
  await mkdir(project);
  await writeFile(join(project, "project.godot"), "config_version=5\n", "utf8");
  await writeFile(executable, "fake", "utf8");
  if (process.platform !== "win32") await chmod(executable, 0o755);
  return { project, executable };
}

test("launch builds only fixed editor/game argv", () => {
  assert.deepEqual(buildGodotLaunchArgv("editor", "C:/Games/项目 project"), ["--path", "C:/Games/项目 project", "--editor"]);
  assert.deepEqual(buildGodotLaunchArgv("game", "C:/Games/项目 project"), ["--path", "C:/Games/项目 project"]);
});

test("launch environment excludes secrets and loader injection", () => {
  const env = buildGodotLaunchEnvironment({
    HOME: "/home/player",
    LANG: "C.UTF-8",
    DISPLAY: ":0",
    NODE_OPTIONS: "--require evil.js",
    GODOMASTER_GODOT_PATH: "/secret/godot",
    AWS_SECRET_ACCESS_KEY: "secret",
    LD_PRELOAD: "/tmp/evil.so",
    PATH: "/usr/bin",
  }, "linux");
  assert.equal(env.HOME, "/home/player");
  assert.equal(env.DISPLAY, ":0");
  assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.GODOMASTER_GODOT_PATH, undefined);
  assert.equal(env.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(env.LD_PRELOAD, undefined);
  assert.equal(env.PATH, undefined);
});

test("launch requires the gate, project file, and external executable; supports dryRun", async (t) => {
  const { project, executable } = await fixture(t);
  const disabled = await launchGodot({ mode: "editor", dryRun: true }, {
    projectRoot: project,
    godotPath: executable,
    launchEnabled: false,
  });
  assert.equal(disabled.launched, false);
  assert.equal(disabled.launchEnabled, false);
  assert.deepEqual(disabled.argv, ["--path", project, "--editor"]);

  await assert.rejects(
    () => launchGodot({ mode: "game" }, { projectRoot: project, godotPath: executable, launchEnabled: false }),
    (error: unknown) => (error as { code?: string }).code === "PROCESS_LAUNCH_DISABLED",
  );

  const inside = join(project, "Godot.exe");
  await writeFile(inside, "fake", "utf8");
  await assert.rejects(
    () => launchGodot({ mode: "game", dryRun: true }, { projectRoot: project, godotPath: inside, launchEnabled: true }),
    (error: unknown) => (error as { code?: string }).code === "PATH_FORBIDDEN",
  );
});

test("launch passes fixed options to the runner and returns startup only", async (t) => {
  const { project, executable } = await fixture(t);
  let captured: GodotLaunchRunOptions | null = null;
  const output = await launchGodot({ mode: "game" }, {
    projectRoot: project,
    godotPath: executable,
    launchEnabled: true,
    runner: async (_path, options) => {
      captured = options;
      return { pid: 4242, startupConfirmed: true };
    },
  });
  assert.ok(captured);
  const capturedOptions = captured as GodotLaunchRunOptions;
  assert.deepEqual(capturedOptions.argv, ["--path", project]);
  assert.equal(capturedOptions.shell, false);
  assert.equal(capturedOptions.detached, true);
  assert.equal(capturedOptions.stdio, "ignore");
  assert.equal(capturedOptions.cwd, project);
  assert.equal(output.launched, true);
  assert.equal(output.pid, 4242);
  assert.equal(output.runtimeVerified, false);
  assert.equal(output.projectCodeMayExecute, true);
});
