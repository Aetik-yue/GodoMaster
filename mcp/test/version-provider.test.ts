import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import test from "node:test";
import {
  GODOT_PROBE_MAX_OUTPUT_BYTES,
  GODOT_PROBE_TIMEOUT_MS,
  createGodotVersionProvider,
  parseGodotVersionOutput,
  type GodotProbeProcessResult,
  type GodotProbeRunOptions,
} from "../src/godot/version-provider.js";

async function temporaryDirectory(t: test.TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-version-provider-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function executable(t: test.TestContext, directory: string, name = "Godot.exe"): Promise<string> {
  const path = join(directory, name);
  await writeFile(path, "fake godot executable");
  return path;
}

function success(stdout: string, stderr = ""): GodotProbeProcessResult {
  return { stdout, stderr, exitCode: 0, timedOut: false, outputTruncated: false, error: null };
}

test("version output parser accepts official, mono, and prerelease builds", () => {
  assert.deepEqual(parseGodotVersionOutput("4.4.1.stable.official.954a8f2e6\n"), {
    exactVersion: "4.4.1",
    prerelease: false,
  });
  assert.deepEqual(parseGodotVersionOutput("4.4.1.stable.mono\r\n"), {
    exactVersion: "4.4.1",
    prerelease: false,
  });
  assert.deepEqual(parseGodotVersionOutput("4.7.2.stable.steam.ed1daf0bf\n"), {
    exactVersion: "4.7.2",
    prerelease: false,
  });
  assert.deepEqual(parseGodotVersionOutput("4.4.1-stable\n"), {
    exactVersion: "4.4.1",
    prerelease: false,
  });
  assert.deepEqual(parseGodotVersionOutput("4.5.dev1\n"), {
    exactVersion: "4.5",
    prerelease: true,
  });
  assert.equal(parseGodotVersionOutput("4.4.1.stable\nunexpected second line"), null);
  assert.equal(parseGodotVersionOutput("Godot version 4.4.1"), null);
  assert.deepEqual(parseGodotVersionOutput("4.4\n"), {
    exactVersion: "4.4",
    prerelease: false,
  });
  assert.deepEqual(parseGodotVersionOutput("4.4.stable.official.abc12345\n"), {
    exactVersion: "4.4",
    prerelease: false,
  });
  assert.equal(parseGodotVersionOutput("4.4.garbage\n"), null);
});

test("unconfigured provider never invokes the runner", async () => {
  let calls = 0;
  const provider = createGodotVersionProvider(async () => {
    calls += 1;
    return success("4.4.1.stable.official.954a8f2e6");
  });
  const result = await provider({ projectRoot: null, godotPath: null });
  assert.equal(result.status, "not_configured");
  assert.equal(result.source, "none");
  assert.equal(result.godotInvoked, false);
  assert.equal(calls, 0);
});

test("provider rejects relative paths and missing executables without invoking the runner", async (t) => {
  const root = await temporaryDirectory(t);
  let calls = 0;
  const provider = createGodotVersionProvider(async () => {
    calls += 1;
    return success("4.4.1.stable");
  });
  const relative = await provider({ projectRoot: null, godotPath: "Godot.exe" });
  assert.equal(relative.status, "error");
  assert.match(relative.message, /absolute path/);
  const missing = await provider({ projectRoot: root, godotPath: join(root, "missing.exe") });
  assert.equal(missing.status, "not_found");
  assert.equal(calls, 0);
});

test("provider requires a regular file outside the project root", async (t) => {
  const root = await temporaryDirectory(t);
  const inside = await executable(t, root, "inside.exe");
  const directoryPath = join(root, "directory.exe");
  await mkdir(directoryPath);
  let calls = 0;
  const provider = createGodotVersionProvider(async () => {
    calls += 1;
    return success("4.4.1.stable");
  });
  const insideResult = await provider({ projectRoot: root, godotPath: inside });
  assert.equal(insideResult.status, "error");
  assert.match(insideResult.message, /inside the project root/);
  const directoryResult = await provider({ projectRoot: null, godotPath: directoryPath });
  assert.equal(directoryResult.status, "error");
  assert.match(directoryResult.message, /regular file/);
  assert.equal(calls, 0);
});

test("provider uses fixed argv, no shell, neutral cwd, minimal environment, and bounded timeout", async (t) => {
  const root = await temporaryDirectory(t);
  const binary = await executable(t, root);
  let captured: GodotProbeRunOptions | undefined;
  const provider = createGodotVersionProvider(async (_path, options) => {
    captured = options;
    return success("4.4.1.stable.official.954a8f2e6\n");
  });
  const result = await provider({ projectRoot: null, godotPath: binary });
  assert.equal(result.status, "detected");
  assert.equal(result.exactVersion, "4.4.1");
  assert.equal(result.godotInvoked, true);
  assert.ok(captured);
  assert.deepEqual(captured.argv, ["--version"]);
  assert.equal(captured.shell, false);
  assert.equal(captured.cwd, parse(tmpdir()).root);
  assert.equal(captured.timeoutMs, GODOT_PROBE_TIMEOUT_MS);
  assert.equal(captured.maxOutputBytes, GODOT_PROBE_MAX_OUTPUT_BYTES);
  assert.equal(captured.env.PATH, undefined);
  assert.equal(captured.env.GODOMASTER_GODOT_PATH, undefined);
  assert.equal(captured.env.NODE_OPTIONS, undefined);
});

test("provider reports timeout, nonzero exit, malformed output, startup errors, and oversized output", async (t) => {
  const root = await temporaryDirectory(t);
  const binary = await executable(t, root);
  const cases: Array<{ processResult: GodotProbeProcessResult; status: string }> = [
    {
      processResult: { stdout: "", stderr: "", exitCode: null, timedOut: true, outputTruncated: false, error: null },
      status: "timeout",
    },
    {
      processResult: { stdout: "", stderr: "failed", exitCode: 7, timedOut: false, outputTruncated: false, error: null },
      status: "nonzero_exit",
    },
    {
      processResult: success("not a Godot version"),
      status: "invalid_output",
    },
    {
      processResult: { stdout: "", stderr: "", exitCode: null, timedOut: false, outputTruncated: false, error: new Error("spawn failed") },
      status: "error",
    },
    {
      processResult: { ...success("x".repeat(GODOT_PROBE_MAX_OUTPUT_BYTES + 1)), outputTruncated: true },
      status: "invalid_output",
    },
  ];
  for (const item of cases) {
    const provider = createGodotVersionProvider(async () => item.processResult);
    const result = await provider({ projectRoot: null, godotPath: binary });
    assert.equal(result.status, item.status);
    assert.equal(result.exactVersion, null);
  }
});

test("provider merges concurrent probes and reuses cache until realpath size or mtime changes", async (t) => {
  const root = await temporaryDirectory(t);
  const binary = await executable(t, root);
  let calls = 0;
  const provider = createGodotVersionProvider(async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 25));
    return success("4.4.1.stable.mono\n");
  });

  const results = await Promise.all(
    Array.from({ length: 6 }, () => provider({ projectRoot: null, godotPath: binary })),
  );
  assert.equal(calls, 1);
  assert.ok(results.every((result) => result.status === "detected"));
  assert.equal(results.filter((result) => result.godotInvoked).length, 1);

  const cached = await provider({ projectRoot: null, godotPath: binary });
  assert.equal(cached.godotInvoked, false);
  assert.equal(calls, 1);

  await writeFile(binary, "a different fake executable with a different size");
  const changed = await provider({ projectRoot: null, godotPath: binary });
  assert.equal(changed.status, "detected");
  assert.equal(calls, 2);

  const changedStats = await stat(binary);
  await writeFile(binary, "x".repeat(changedStats.size));
  await utimes(binary, new Date(), new Date(Date.now() + 2_000));
  const touched = await provider({ projectRoot: null, godotPath: binary });
  assert.equal(touched.status, "detected");
  assert.equal(calls, 3);
});
