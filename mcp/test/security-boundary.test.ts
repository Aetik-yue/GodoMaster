import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const repoRoot = resolve(import.meta.dirname, "../..");
const skillRoot = join(repoRoot, ".claude", "skills", "godomaster");
const serverEntry = join(repoRoot, "mcp", "dist", "index.js");

async function connect(env: Record<string, string>) {
  const client = new Client({ name: "godomaster-security-boundary", version: "2.8.0" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    cwd: repoRoot,
    env: { GODOMASTER_SKILL_ROOT: skillRoot, ...env },
    stderr: "pipe",
  }));
  return client;
}

function errorCode(result: Awaited<ReturnType<Client["callTool"]>>): string {
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent, undefined);
  const content = result.content[0];
  assert.ok(content && content.type === "text");
  const payload = JSON.parse(content.text) as { schemaVersion: number; error: { code: string; retryable: boolean } };
  assert.equal(payload.schemaVersion, 1);
  assert.equal(typeof payload.error.retryable, "boolean");
  return payload.error.code;
}

test("stdio enforces project-root containment and protected roots without poisoning the server", { timeout: 30_000 }, async () => {
  const sandbox = await mkdtemp(join(tmpdir(), "godomaster-security-"));
  const root = join(sandbox, "project");
  const nested = join(root, "nested");
  const sibling = join(sandbox, "project-other");
  const outside = join(sandbox, "outside");
  const protectedRoot = join(root, ".git");
  await Promise.all([root, nested, sibling, outside, protectedRoot].map((path) => mkdir(path, { recursive: true })));
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  await writeFile(join(nested, "project.godot"), "config_version=5\n");
  await writeFile(join(sibling, "project.godot"), "config_version=5\n");
  await writeFile(join(outside, "project.godot"), "config_version=5\n");
  await writeFile(join(protectedRoot, "project.godot"), "config_version=5\n");

  const client = await connect({ GODOMASTER_PROJECT_ROOT: root });
  try {
    const implicit = await client.callTool({ name: "godomaster_inspect_project_static", arguments: {} });
    assert.notEqual(implicit.isError, true);
    const allowed = await client.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot: nested } });
    assert.notEqual(allowed.isError, true);

    for (const projectRoot of [sibling, outside, protectedRoot]) {
      const rejected = await client.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot } });
      assert.equal(errorCode(rejected), "PATH_FORBIDDEN");
    }
    const relative = await client.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot: "relative/project" } });
    assert.equal(errorCode(relative), "INVALID_INPUT");

    const catalog = await client.callTool({ name: "godomaster_catalog", arguments: {} });
    assert.notEqual(catalog.isError, true);
  } finally {
    await client.close();
    await rm(sandbox, { recursive: true, force: true });
  }
});

test("stdio gates writes and process launch behind explicit opt-in", { timeout: 30_000 }, async () => {
  const sandbox = await mkdtemp(join(tmpdir(), "godomaster-security-gates-"));
  const root = join(sandbox, "project");
  const godot = join(sandbox, "Godot.exe");
  await mkdir(root);
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  await writeFile(join(root, "keep.txt"), "keep\n");
  await writeFile(join(sandbox, "outside.txt"), "outside\n");
  await writeFile(godot, "fake godot", "utf8");
  if (process.platform !== "win32") await chmod(godot, 0o755);

  const client = await connect({ GODOMASTER_PROJECT_ROOT: root, GODOMASTER_GODOT_PATH: godot });
  try {
    const write = await client.callTool({
      name: "godomaster_write_code",
      arguments: { files: [{ path: "scripts/blocked.gd", content: "extends Node\n" }] },
    });
    assert.equal(errorCode(write), "WRITES_DISABLED");
    const scaffold = await client.callTool({
      name: "godomaster_create_project",
      arguments: { projectName: "Blocked", renderer: "mobile", engineVersion: "4.4" },
    });
    assert.equal(errorCode(scaffold), "WRITES_DISABLED");
    const edit = await client.callTool({
      name: "godomaster_edit_project_files",
      arguments: { operations: [{ kind: "write", path: "scripts/blocked.gd", content: "extends Node\n" }] },
    });
    assert.equal(errorCode(edit), "WRITES_DISABLED");
    const launch = await client.callTool({ name: "godomaster_launch_project", arguments: { mode: "game" } });
    assert.equal(errorCode(launch), "PROCESS_LAUNCH_DISABLED");
    const validation = await client.callTool({ name: "godomaster_validate_project", arguments: { mode: "import" } });
    assert.equal(errorCode(validation), "ENGINE_EXECUTION_DISABLED");
    const tests = await client.callTool({ name: "godomaster_run_tests", arguments: { runner: "custom", scriptPath: "tests/test.gd" } });
    assert.equal(errorCode(tests), "ENGINE_EXECUTION_DISABLED");
    const editor = await client.callTool({ name: "godomaster_editor_status", arguments: {} });
    assert.equal(errorCode(editor), "EDITOR_BRIDGE_DISABLED");
    const escape = await client.callTool({
      name: "godomaster_read_project_file",
      arguments: { path: "../outside.txt" },
    });
    assert.equal(errorCode(escape), "PATH_FORBIDDEN");
  } finally {
    await client.close();
    await rm(sandbox, { recursive: true, force: true });
  }
});

test("stdio rejects unconfigured project roots unless the user explicitly opts in", { timeout: 30_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "godomaster-security-unconfigured-"));
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  try {
    const deniedClient = await connect({});
    try {
      const denied = await deniedClient.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot: root } });
      assert.equal(errorCode(denied), "PROJECT_ROOT_NOT_ALLOWED");
    } finally {
      await deniedClient.close();
    }

    const allowedClient = await connect({ GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT: "1" });
    try {
      const allowed = await allowedClient.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot: root } });
      assert.notEqual(allowed.isError, true);
    } finally {
      await allowedClient.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("stdio allows outside roots only with explicit override and supports CLAUDE_PROJECT_DIR fallback", { timeout: 30_000 }, async () => {
  const sandbox = await mkdtemp(join(tmpdir(), "godomaster-security-override-"));
  const root = join(sandbox, "project");
  const outside = join(sandbox, "outside");
  await mkdir(root);
  await mkdir(outside);
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  await writeFile(join(outside, "project.godot"), "config_version=5\n");

  const fallbackClient = await connect({ CLAUDE_PROJECT_DIR: root });
  try {
    const fallback = await fallbackClient.callTool({ name: "godomaster_detect_godot", arguments: {} });
    assert.notEqual(fallback.isError, true);
  } finally {
    await fallbackClient.close();
  }

  const overrideClient = await connect({
    GODOMASTER_PROJECT_ROOT: root,
    GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE: "1",
  });
  try {
    const allowed = await overrideClient.callTool({ name: "godomaster_inspect_project_static", arguments: { projectRoot: outside } });
    assert.notEqual(allowed.isError, true);
  } finally {
    await overrideClient.close();
    await rm(sandbox, { recursive: true, force: true });
  }
});
