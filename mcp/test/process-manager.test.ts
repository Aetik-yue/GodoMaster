import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { GodotProcessManager, type ManagedChild } from "../src/godot/process-manager.js";

async function fixture(t: test.TestContext): Promise<{ project: string; executable: string; root: string }> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-manager-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "project");
  const executable = join(root, "Godot.exe");
  await mkdir(project);
  await writeFile(join(project, "project.godot"), "config_version=5\n");
  await writeFile(executable, "fake", "utf8");
  if (process.platform !== "win32") await chmod(executable, 0o755);
  return { project, executable, root };
}

class FakeChild extends EventEmitter {
  readonly pid: number;
  private readonly emitOnKill: boolean;
  killedWith: NodeJS.Signals | null = null;
  constructor(pid: number, emitOnKill = false) {
    super();
    this.pid = pid;
    this.emitOnKill = emitOnKill;
  }
  kill(signal?: NodeJS.Signals): boolean {
    this.killedWith = signal ?? null;
    if (this.emitOnKill) this.emit("exit", 0, signal ?? null);
    return true;
  }
}

test("process manager tracks PID, status, log output, and natural exit", async (t) => {
  const { project, executable, root } = await fixture(t);
  const child = new FakeChild(4321);
  const manager = new GodotProcessManager({
    logDirectory: join(root, "logs"),
    starter: async () => ({ pid: 4321, child: child as unknown as ManagedChild }),
  });
  const launched = await manager.launch({ mode: "game" }, {
    projectRoot: project,
    godotPath: executable,
    launchEnabled: true,
  });
  assert.ok(launched.jobId);
  assert.equal(launched.pid, 4321);
  assert.equal(launched.logCaptured, true);
  assert.ok(launched.logPath);
  const running = await manager.get(launched.jobId);
  assert.equal(running.status, "running");
  assert.equal(running.pid, 4321);

  await writeFile(launched.logPath, "hello from Godot\n");
  const log = await manager.readLog(launched.jobId, { maxChars: 1_000 });
  assert.equal(log.content, "hello from Godot\n");
  assert.equal(log.totalChars, log.content.length);

  child.emit("exit", 0, null);
  await new Promise((resolve) => setImmediate(resolve));
  const exited = await manager.get(launched.jobId);
  assert.equal(exited.status, "exited");
  assert.equal(exited.exitCode, 0);
  assert.equal((await manager.list()).length, 1);
});

test("process manager stops only tracked jobs and supports dry-run without a job", async (t) => {
  const { project, executable, root } = await fixture(t);
  const child = new FakeChild(99, true);
  const manager = new GodotProcessManager({
    logDirectory: join(root, "logs"),
    starter: async () => ({ pid: 99, child: child as unknown as ManagedChild }),
  });
  const launched = await manager.launch({ mode: "editor" }, {
    projectRoot: project,
    godotPath: executable,
    launchEnabled: true,
  });
  assert.ok(launched.jobId);
  child.on("exit", () => undefined);
  const stopped = await manager.stop(launched.jobId);
  assert.equal(child.killedWith, "SIGTERM");
  assert.equal(stopped.status, "stopped");
  assert.equal(stopped.stopped, true);

  const dry = await manager.launch({ mode: "game", dryRun: true }, {
    projectRoot: project,
    godotPath: executable,
    launchEnabled: false,
  });
  assert.equal(dry.jobId, null);
  assert.equal(dry.launched, false);
  await assert.rejects(() => manager.get("missing"), (error: unknown) => (error as { code?: string }).code === "NOT_FOUND");
});
