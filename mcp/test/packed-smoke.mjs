import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { lstat, mkdir, mkdtemp, readFile, readdir, readlink, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";

const usage = "Usage: node test/packed-smoke.mjs <installed-package-dir> <canonical-skill-dir>";

async function assertDirectory(path, label) {
  const stats = await lstat(path);
  assert.ok(stats.isDirectory(), `${label} is not a directory: ${path}`);
}

async function hashTree(root) {
  const hash = createHash("sha256");
  async function visit(relativePath) {
    const absolutePath = relativePath ? join(root, relativePath) : root;
    const stats = await lstat(absolutePath);
    hash.update(`${relativePath || "."}\0${stats.isDirectory() ? "dir" : stats.isSymbolicLink() ? "link" : "file"}\0`);
    if (stats.isDirectory()) {
      const entries = await readdir(absolutePath);
      entries.sort((left, right) => left.localeCompare(right));
      for (const entry of entries) await visit(relativePath ? `${relativePath}/${entry}` : entry);
    } else if (stats.isSymbolicLink()) {
      hash.update(await readlink(absolutePath));
    } else {
      hash.update(await readFile(absolutePath));
    }
    hash.update("\0");
  }
  await visit("");
  return hash.digest("hex");
}

async function main() {
  const packageArg = process.argv[2];
  const skillArg = process.argv[3];
  assert.ok(packageArg && skillArg, usage);
  assert.ok(isAbsolute(packageArg) && isAbsolute(skillArg), "Both arguments must be absolute paths.");
  const packageDir = resolve(packageArg);
  const skillDir = resolve(skillArg);
  await assertDirectory(packageDir, "Installed package");
  await assertDirectory(skillDir, "Canonical skill");
  const packageJson = JSON.parse(await readFile(join(packageDir, "package.json"), "utf8"));
  assert.equal(typeof packageJson.version, "string");
  assert.equal(packageJson.bin?.["godomaster-mcp"], "dist/index.js");
  const serverEntry = resolve(packageDir, packageJson.bin["godomaster-mcp"]);
  await lstat(serverEntry);
  for (const required of ["data/templates.json", "data/search-aliases.json", "README.md", "LICENSE"]) {
    await lstat(join(packageDir, required));
  }
  const packageEntries = await readdir(packageDir);
  for (const entry of packageEntries) {
    assert.ok(["dist", "data", "editor-addon", "README.md", "LICENSE", "package.json", "node_modules"].includes(entry), `Unexpected package entry: ${entry}`);
  }

  const unrelatedRoot = await mkdtemp(join(tmpdir(), "godomaster packed 无关 cwd "));
  const sandboxRoot = join(unrelatedRoot, "sandbox");
  const projectRoot = join(sandboxRoot, "项目 project");
  const writeRoot = join(sandboxRoot, "write project");
  const scaffoldRoot = join(sandboxRoot, "scaffold project");
  await mkdir(projectRoot, { recursive: true });
  await mkdir(writeRoot);
  await writeFile(join(projectRoot, "project.godot"), "config_version=5\n\n[application]\nconfig/name=\"Packed Smoke\"\n");
  await writeFile(join(writeRoot, "project.godot"), "config_version=5\n");

  const beforeHash = await hashTree(skillDir);
  const beforeProjectHash = await hashTree(projectRoot);
  const env = { ...process.env };
  for (const key of [
    "GODOMASTER_PROJECT_ROOT",
    "CLAUDE_PROJECT_DIR",
    "GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE",
    "GODOMASTER_GODOT_PATH",
    "GODOMASTER_ENABLE_WRITES",
    "GODOMASTER_ENABLE_PROCESS_LAUNCH",
    "GODOMASTER_ENABLE_EDITOR_BRIDGE",
    "GODOMASTER_EDITOR_BRIDGE_PORT",
    "CLAUDE_PLUGIN_ROOT",
  ]) delete env[key];
  env.GODOMASTER_SKILL_ROOT = skillDir;
  env.GODOMASTER_PROJECT_ROOT = sandboxRoot;
  env.GODOMASTER_GODOT_PATH = process.execPath;
  env.GODOMASTER_ENABLE_WRITES = "1";
  env.GODOMASTER_ENABLE_EDITOR_BRIDGE = "1";
  env.GODOMASTER_EDITOR_BRIDGE_PORT = "65534";

  const child = spawn(process.execPath, [serverEntry], {
    cwd: unrelatedRoot,
    env,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdin.setEncoding("utf8");
  let resolveChildExit;
  const childExit = new Promise((resolvePromise) => {
    resolveChildExit = resolvePromise;
  });
  child.once("exit", () => resolveChildExit());
  const stdout = createInterface({ input: child.stdout });
  const pending = new Map();
  let stderr = "";
  let stdoutPollution = null;
  let nextId = 1;
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-16_384);
  });
  stdout.on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      stdoutPollution ??= line;
      return;
    }
    if (message.id === undefined || !pending.has(message.id)) return;
    const entry = pending.get(message.id);
    pending.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error(`MCP error: ${JSON.stringify(message.error)}`));
    else entry.resolve(message.result);
  });
  child.on("error", (error) => {
    resolveChildExit();
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    pending.clear();
  });
  child.on("exit", (code, signal) => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(`MCP server exited early (${code ?? signal}): ${stderr}`));
    }
    pending.clear();
  });

  function request(method, params = {}) {
    const id = nextId++;
    return new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timed out waiting for ${method}: ${stderr}`));
      }, 20_000);
      pending.set(id, { resolve: resolvePromise, reject, timer });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  function notify(method, params = {}) {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  function structured(result) {
    assert.ok(result && result.structuredContent, `Missing structuredContent: ${JSON.stringify(result)}`);
    return result.structuredContent;
  }

  function toolErrorCode(result) {
    assert.equal(result?.isError, true, `Expected tool error: ${JSON.stringify(result)}`);
    const content = result.content?.[0];
    assert.ok(content && typeof content.text === "string", "Missing structured tool error text.");
    return JSON.parse(content.text).error?.code;
  }

  try {
    const initialized = await request("initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "godomaster-packed-smoke", version: "1.0.0" },
    });
    assert.equal(initialized.serverInfo.name, "godomaster");
    assert.equal(initialized.serverInfo.version, packageJson.version);
    notify("notifications/initialized");

    const tools = await request("tools/list");
    const names = tools.tools.map((tool) => tool.name);
    for (const expected of [
      "godomaster_catalog",
      "godomaster_route_task",
      "godomaster_search_knowledge",
      "godomaster_get_reference",
      "godomaster_get_version_info",
      "godomaster_detect_godot",
      "godomaster_inspect_project_static",
      "godomaster_plan_acceptance",
      "godomaster_evaluate_acceptance",
      "godomaster_generate_code",
      "godomaster_refresh_index",
      "godomaster_read_project_file",
      "godomaster_create_project",
      "godomaster_write_code",
      "godomaster_edit_project_files",
      "godomaster_editor_edit_node",
      "godomaster_editor_inspect_node",
      "godomaster_editor_scene_tree",
      "godomaster_editor_status",
      "godomaster_editor_ui",
      "godomaster_install_editor_bridge",
      "godomaster_launch_project",
      "godomaster_validate_project",
      "godomaster_run_tests",
      "godomaster_inspect_resource_graph",
      "godomaster_get_process_status",
      "godomaster_read_process_log",
      "godomaster_stop_process",
    ]) assert.ok(names.includes(expected), `Missing tool: ${expected}`);
    assert.equal(names.length, 28);

    const catalog = structured(await request("tools/call", {
      name: "godomaster_catalog",
      arguments: { includeSections: true },
    }));
    assert.ok(catalog.references.length > 0);
    assert.ok(catalog.templates.length >= 6);
    assert.match(catalog.stats.indexHash, /^[a-f0-9]{64}$/);
    const saveReference = catalog.references.find((reference) => reference.id === "14-godot-file-io");
    const saveSection = saveReference?.sections?.find((section) => section.heading === "Save/Load JSON Helpers");
    assert.ok(saveSection?.id, "Packed catalog is missing the save helper section");

    const version = structured(await request("tools/call", {
      name: "godomaster_get_version_info",
      arguments: {},
    }));
    assert.equal(version.release.version, packageJson.version);
    assert.equal(catalog.freshness.stale, false);
    assert.equal(catalog.lifecycle.length, 8);

    const lifecycleResource = await request("resources/read", { uri: "godomaster://lifecycle" });
    const lifecycleContent = lifecycleResource.contents?.[0];
    assert.ok(lifecycleContent && typeof lifecycleContent.text === "string");
    const lifecycleData = JSON.parse(lifecycleContent.text);
    assert.equal(lifecycleData.schemaVersion, 1);
    assert.equal(lifecycleData.stages.length, 8);

    const route = structured(await request("tools/call", {
      name: "godomaster_route_task",
      arguments: { task: "Save/load JSON migration", engineVersion: "4.4" },
    }));
    assert.equal(route.candidates[0].route.primary, "14-godot-file-io");
    assert.equal(route.suggestedPlanInput.primaryReference, "14-godot-file-io");

    const search = structured(await request("tools/call", {
      name: "godomaster_search_knowledge",
      arguments: { query: "存档", limit: 3 },
    }));
    assert.ok(search.results.length > 0);

    const audit = structured(await request("tools/call", {
      name: "godomaster_inspect_project_static",
      arguments: { projectRoot, engineVersion: "4.4", limit: 20, includePasses: false },
    }));
    assert.equal(audit.execution.godotInvoked, false);
    assert.equal(audit.summary.fail, 0);
    assert.equal(audit.omittedFindingCount, 0);
    assert.equal(audit.returnedFindingCount, audit.findings.length);
    assert.match(audit.resultFingerprint, /^[a-f0-9]{64}$/);

    const acceptance = structured(await request("tools/call", {
      name: "godomaster_plan_acceptance",
      arguments: {
        task: "Verify packed save helpers",
        primaryReference: "14-godot-file-io",
        companionReferences: ["17-godot-testing"],
        engineVersion: "4.4",
        projectRoot,
        validationDepth: "unit",
      },
    }));
    assert.ok(acceptance.acceptanceItems.length > 0);
    assert.ok(acceptance.acceptanceItems.every((item) => item.status === "pending"));
    assert.ok(acceptance.preflight);

    const evaluation = structured(await request("tools/call", {
      name: "godomaster_evaluate_acceptance",
      arguments: {
        plan: acceptance,
        evidence: acceptance.acceptanceItems.map((item) => ({
          itemId: item.id,
          status: "passed",
          summary: "Packed smoke evidence.",
        })),
      },
    }));
    assert.equal(evaluation.overall, "complete");
    assert.equal(evaluation.execution.testsRun, false);

    const generated = structured(await request("tools/call", {
      name: "godomaster_generate_code",
      arguments: { templateId: "health-component" },
    }));
    assert.match(generated.code, /class_name HealthComponent/);
    assert.equal(generated.written, false);

    const documentTemplate = structured(await request("tools/call", {
      name: "godomaster_generate_code",
      arguments: { templateId: "concept-brief" },
    }));
    assert.equal(documentTemplate.kind, "document");
    assert.match(documentTemplate.code, /^<!-- Source: references\/22-game-concept-preproduction\.md:/);
    assert.equal(documentTemplate.written, false);

    const readBefore = structured(await request("tools/call", {
      name: "godomaster_read_project_file",
      arguments: { projectRoot, path: "project.godot", limit: 2 },
    }));
    assert.equal(readBefore.lineStart, 1);
    assert.match(readBefore.content, /config_version=5/);
    assert.match(readBefore.sourceContentHash, /^[a-f0-9]{64}$/);

    const written = structured(await request("tools/call", {
      name: "godomaster_write_code",
      arguments: {
        projectRoot: writeRoot,
        files: [{ path: "scripts/smoke.gd", content: "extends Node\n\n# packed smoke\n" }],
      },
    }));
    assert.equal(written.applied, true);
    assert.equal(written.dryRun, false);
    assert.equal(written.files[0].action, "create");
    const readWritten = structured(await request("tools/call", {
      name: "godomaster_read_project_file",
      arguments: { projectRoot: writeRoot, path: "scripts/smoke.gd" },
    }));
    assert.equal(readWritten.content, "extends Node\n\n# packed smoke\n");
    assert.equal(readWritten.sourceContentHash, written.files[0].sha256);

    const dryWritten = structured(await request("tools/call", {
      name: "godomaster_write_code",
      arguments: {
        projectRoot: writeRoot,
        files: [{ path: "scripts/dry.gd", content: "extends Node\n" }],
        dryRun: true,
      },
    }));
    assert.equal(dryWritten.applied, false);
    await assert.rejects(() => lstat(join(writeRoot, "scripts/dry.gd")), /ENOENT/);

    const edited = structured(await request("tools/call", {
      name: "godomaster_edit_project_files",
      arguments: {
        projectRoot: writeRoot,
        operations: [{ kind: "write", path: "scripts/edit.gd", content: "extends Node\n" }],
        dryRun: true,
      },
    }));
    assert.equal(edited.applied, false);
    assert.equal(edited.dryRun, true);
    await assert.rejects(() => lstat(join(writeRoot, "scripts/edit.gd")), /ENOENT/);

    const graph = structured(await request("tools/call", {
      name: "godomaster_inspect_resource_graph",
      arguments: { projectRoot },
    }));
    assert.ok(graph.stats.filesScanned >= 1);
    assert.ok(Array.isArray(graph.nodes));
    assert.ok(Array.isArray(graph.edges));

    const processes = structured(await request("tools/call", {
      name: "godomaster_get_process_status",
      arguments: {},
    }));
    assert.deepEqual(processes.jobs, []);

    const editor = structured(await request("tools/call", {
      name: "godomaster_editor_status",
      arguments: {},
    }));
    assert.equal(editor.connected, false);

    const bridgeInstall = structured(await request("tools/call", {
      name: "godomaster_install_editor_bridge",
      arguments: { projectRoot: writeRoot, dryRun: true },
    }));
    assert.equal(bridgeInstall.applied, false);
    assert.equal(bridgeInstall.dryRun, true);
    assert.ok(bridgeInstall.files.some((file) => file.path === "addons/godomaster_editor/plugin.gd"));
    await assert.rejects(() => lstat(join(writeRoot, "addons/godomaster_editor/plugin.gd")), /ENOENT/);

    const scaffold = structured(await request("tools/call", {
      name: "godomaster_create_project",
      arguments: {
        projectRoot: scaffoldRoot,
        projectName: "Packed Scaffold",
        renderer: "gl_compatibility",
        engineVersion: "4.4",
        dryRun: true,
      },
    }));
    assert.equal(scaffold.applied, false);
    assert.equal(scaffold.dryRun, true);
    assert.equal(scaffold.files.length, 5);
    await assert.rejects(() => lstat(scaffoldRoot), /ENOENT/);

    const launchDry = structured(await request("tools/call", {
      name: "godomaster_launch_project",
      arguments: { projectRoot, mode: "game", dryRun: true },
    }));
    assert.equal(launchDry.launched, false);
    assert.equal(launchDry.dryRun, true);
    assert.deepEqual(launchDry.argv, ["--path", launchDry.projectRoot]);
    assert.equal(launchDry.shell, false);
    assert.equal(launchDry.detached, true);
    assert.equal(launchDry.stdio, "log-file");
    assert.equal(launchDry.runtimeVerified, false);
    assert.equal(toolErrorCode(await request("tools/call", {
      name: "godomaster_launch_project",
      arguments: { projectRoot, mode: "editor" },
    })), "PROCESS_LAUNCH_DISABLED");

    const refreshed = structured(await request("tools/call", {
      name: "godomaster_refresh_index",
      arguments: {},
    }));
    assert.equal(refreshed.refreshed, true);
    assert.equal(refreshed.index.stale, false);
    assert.match(refreshed.index.indexHash, /^[a-f0-9]{64}$/);

    const fullReference = await request("resources/read", {
      uri: "godomaster://reference/14-godot-file-io/full",
    });
    const fullContent = fullReference.contents?.[0];
    assert.ok(fullContent && typeof fullContent.text === "string");
    const fullData = JSON.parse(fullContent.text);
    assert.equal(fullData.schemaVersion, 1);
    assert.equal(fullData.part, "full");
    assert.equal(fullData.truncated, false);
    assert.match(fullData.content, /Save/);

    const sectionReference = await request("resources/read", {
      uri: `godomaster://reference/14-godot-file-io/section/${encodeURIComponent(saveSection.id)}`,
    });
    const sectionContent = sectionReference.contents?.[0];
    assert.ok(sectionContent && typeof sectionContent.text === "string");
    const sectionData = JSON.parse(sectionContent.text);
    assert.equal(sectionData.schemaVersion, 1);
    assert.equal(sectionData.part, "section");
    assert.equal(sectionData.sectionId, saveSection.id);
    assert.match(sectionData.content, /func save_json/);
    assert.equal(sectionData.truncated, false);

    const detection = structured(await request("tools/call", {
      name: "godomaster_detect_godot",
      arguments: { projectRoot },
    }));
    assert.equal(detection.engine.source, "configured_executable");
    assert.equal(detection.engine.godotInvoked, true);
    assert.equal(detection.projectCodeExecuted, false);
    assert.equal(detection.projectFilesWrittenByServer, false);
    assert.equal(stdoutPollution, null, `Non-JSON stdout line: ${stdoutPollution}`);
  } finally {
    try {
      child.stdin.end();
      child.kill();
      const forcedExit = setTimeout(() => child.kill("SIGKILL"), 2_000);
      await childExit;
      clearTimeout(forcedExit);
    } catch {
      // The process may already have exited after a failed request.
    }
    const afterHash = await hashTree(skillDir);
    const afterProjectHash = await hashTree(projectRoot);
    assert.equal(afterHash, beforeHash, "Packed MCP smoke must not modify the canonical skill tree.");
    assert.equal(afterProjectHash, beforeProjectHash, "Packed MCP smoke must not modify project files.");
    await rm(unrelatedRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  console.log(`Packed stdio smoke passed: ${packageDir}`);
  console.log(`Canonical skill SHA-256 tree hash: ${beforeHash}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
