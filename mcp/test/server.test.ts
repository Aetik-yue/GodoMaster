import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const repoRoot = resolve(import.meta.dirname, "../..");
const skillRoot = join(repoRoot, ".claude", "skills", "godomaster");
const serverEntry = join(repoRoot, "mcp", "dist", "index.js");

async function hashFile(path: string): Promise<string> {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

function structured(result: Awaited<ReturnType<Client["callTool"]>>): Record<string, any> {
  assert.ok(result.structuredContent);
  return result.structuredContent as Record<string, any>;
}

test("MCP stdio server exposes default-read-only knowledge, audit, planning, and opt-in tools", { timeout: 30_000 }, async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "godomaster-mcp-project-"));
  await writeFile(
    join(projectRoot, "project.godot"),
    'config_version=5\n\n[application]\nrun/main_scene="res://main.tscn"\n\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n',
  );
  await writeFile(join(projectRoot, "main.tscn"), '[gd_scene format=3]\n\n[node name="Main" type="Node2D"]\n');
  await writeFile(join(projectRoot, "player.gd"), 'extends Node\nclass_name Player\n');

  const before = {
    project: await hashFile(join(projectRoot, "project.godot")),
    scene: await hashFile(join(projectRoot, "main.tscn")),
    script: await hashFile(join(projectRoot, "player.gd")),
  };

  const client = new Client({ name: "godomaster-mcp-test", version: "2.8.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    cwd: repoRoot,
    env: {
      GODOMASTER_SKILL_ROOT: skillRoot,
      GODOMASTER_PROJECT_ROOT: projectRoot,
    },
    stderr: "pipe",
  });

  try {
    await client.connect(transport);

    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name);
    for (const expected of [
      "godomaster_catalog",
      "godomaster_create_project",
      "godomaster_detect_godot",
      "godomaster_edit_project_files",
      "godomaster_editor_edit_node",
      "godomaster_editor_inspect_node",
      "godomaster_editor_scene_tree",
      "godomaster_editor_status",
      "godomaster_editor_ui",
      "godomaster_evaluate_acceptance",
      "godomaster_generate_code",
      "godomaster_get_process_status",
      "godomaster_get_reference",
      "godomaster_get_version_info",
      "godomaster_inspect_project_static",
      "godomaster_inspect_resource_graph",
      "godomaster_install_editor_bridge",
      "godomaster_launch_project",
      "godomaster_plan_acceptance",
      "godomaster_read_process_log",
      "godomaster_read_project_file",
      "godomaster_refresh_index",
      "godomaster_route_task",
      "godomaster_run_tests",
      "godomaster_search_knowledge",
      "godomaster_stop_process",
      "godomaster_validate_project",
      "godomaster_write_code",
    ]) {
      assert.ok(names.includes(expected), `missing tool ${expected}`);
    }
    const mutating = new Set([
      "godomaster_create_project",
      "godomaster_write_code",
      "godomaster_edit_project_files",
      "godomaster_editor_edit_node",
      "godomaster_editor_ui",
      "godomaster_install_editor_bridge",
    ]);
    const launching = new Set(["godomaster_launch_project"]);
    const engine = new Set(["godomaster_validate_project", "godomaster_run_tests"]);
    const processControl = new Set(["godomaster_stop_process"]);
    for (const tool of tools.tools) {
      if (launching.has(tool.name)) {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.destructiveHint, true);
        assert.equal(tool.annotations?.openWorldHint, true);
        assert.equal(tool.annotations?.idempotentHint, false);
      } else if (mutating.has(tool.name) || engine.has(tool.name) || processControl.has(tool.name)) {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.destructiveHint, true);
        assert.equal(tool.annotations?.openWorldHint, false);
        assert.equal(tool.annotations?.idempotentHint, false);
      } else {
        assert.equal(tool.annotations?.readOnlyHint, true);
        assert.equal(tool.annotations?.destructiveHint, false);
        assert.equal(tool.annotations?.openWorldHint, false);
        assert.equal(tool.annotations?.idempotentHint, true);
      }
    }

    const search = await client.callTool({
      name: "godomaster_search_knowledge",
      arguments: { query: "存档", limit: 5 },
    });
    const searchData = structured(search);
    assert.equal(searchData.searchMode, "lexical_with_aliases");

    const reference = await client.callTool({
      name: "godomaster_get_reference",
      arguments: { referenceId: "14-godot-file-io", part: "checklist" },
    });
    assert.equal(structured(reference).referenceId, "14-godot-file-io");

    const version = await client.callTool({
      name: "godomaster_get_version_info",
      arguments: { engineVersion: "4.4.1-stable", capability: "export_storage" },
    });
    assert.equal(structured(version).release.version, "2.8.0");

    const manualDetection = await client.callTool({
      name: "godomaster_detect_godot",
      arguments: { engineVersion: "4.4.1.stable.official.abc12345" },
    });
    const manualData = structured(manualDetection);
    assert.equal(manualData.engine.status, "manual");
    assert.equal(manualData.engine.source, "user_supplied");
    assert.equal(manualData.engine.normalizedVersion, "4.4.1");
    assert.equal(manualData.engine.godotInvoked, false);
    assert.equal(manualData.projectCodeExecuted, false);

    const unconfiguredDetection = await client.callTool({
      name: "godomaster_detect_godot",
      arguments: {},
    });
    assert.equal(structured(unconfiguredDetection).engine.status, "not_configured");

    const audit = await client.callTool({
      name: "godomaster_inspect_project_static",
      arguments: { projectRoot },
    });
    const auditData = structured(audit);
    assert.equal(auditData.execution.godotInvoked, false);
    assert.equal(auditData.execution.testsRun, false);

    const refreshed = await client.callTool({ name: "godomaster_refresh_index", arguments: {} });
    assert.equal(structured(refreshed).refreshed, true);
    assert.equal(structured(refreshed).index.stale, false);

    const plan = await client.callTool({
      name: "godomaster_plan_acceptance",
      arguments: {
        task: "Verify save migration",
        primaryReference: "14-godot-file-io",
        companionReferences: ["17-godot-testing"],
        engineVersion: "4.4.1-stable",
      },
    });
    const planData = structured(plan);
    assert.equal(planData.execution.testsRun, false);
    assert.ok(Array.isArray(planData.acceptanceItems));
    assert.ok(planData.acceptanceItems.every((item: { status: string }) => item.status === "pending"));

    const resources = await client.listResources();
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://lifecycle"));
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://catalog"));
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://reference/14-godot-file-io"));
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://reference/14-godot-file-io/full"));

    const resource = await client.readResource({ uri: "godomaster://reference/14-godot-file-io" });
    const firstContent = resource.contents[0];
    assert.ok(firstContent && "text" in firstContent);
    assert.match(firstContent.text, /Save/);

    const fullResource = await client.readResource({ uri: "godomaster://reference/14-godot-file-io/full" });
    const fullContent = fullResource.contents[0];
    assert.ok(fullContent && "text" in fullContent);
    const fullData = JSON.parse(fullContent.text);
    assert.equal(fullData.schemaVersion, 1);
    assert.equal(fullData.part, "full");
    assert.equal(fullData.truncated, false);
    assert.equal(fullData.referenceId, "14-godot-file-io");

    const checklistResource = await client.readResource({ uri: "godomaster://checklists/14-godot-file-io" });
    const checklistContent = checklistResource.contents[0];
    assert.ok(checklistContent && "text" in checklistContent);
    const checklistData = JSON.parse(checklistContent.text);
    assert.equal(checklistData.schemaVersion, 1);
    assert.equal(checklistData.referenceId, "14-godot-file-io");
    assert.ok(Array.isArray(checklistData.items));

    const prompts = await client.listPrompts();
    assert.ok(prompts.prompts.some((prompt) => prompt.name === "godomaster_intake"));
    const prompt = await client.getPrompt({ name: "godomaster_acceptance_report", arguments: { task: "Save migration" } });
    assert.equal(prompt.messages[0]?.role, "user");

    const badReference = await client.callTool({
      name: "godomaster_get_reference",
      arguments: { referenceId: "missing" },
    });
    assert.equal(badReference.isError, true);
    assert.equal(badReference.structuredContent, undefined);
    const badReferenceText = badReference.content[0]?.type === "text" ? badReference.content[0].text : "";
    assert.equal((JSON.parse(badReferenceText) as { error: { code: string } }).error.code, "UNKNOWN_REFERENCE");

    await assert.rejects(() => client.callTool({ name: "godomaster_unknown", arguments: {} }));
  } finally {
    await client.close();
  }

  const after = {
    project: await hashFile(join(projectRoot, "project.godot")),
    scene: await hashFile(join(projectRoot, "main.tscn")),
    script: await hashFile(join(projectRoot, "player.gd")),
  };
  assert.deepEqual(after, before, "MCP calls must not modify project files");
  await rm(projectRoot, { recursive: true, force: true });
});
