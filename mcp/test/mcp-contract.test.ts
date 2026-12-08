import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const repoRoot = resolve(import.meta.dirname, "../..");
const skillRoot = join(repoRoot, ".claude", "skills", "godomaster");
const serverEntry = join(repoRoot, "mcp", "dist", "index.js");

function toolError(result: Awaited<ReturnType<Client["callTool"]>>): string {
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent, undefined);
  const content = result.content[0];
  assert.ok(content && content.type === "text");
  const payload = JSON.parse(content.text) as { schemaVersion: number; error: { code: string; message: string; retryable: boolean } };
  assert.equal(payload.schemaVersion, 1);
  assert.equal(typeof payload.error.message, "string");
  assert.equal(typeof payload.error.retryable, "boolean");
  return payload.error.code;
}

test("MCP consumer contract exposes stable tools, prompts, resources, and errors", { timeout: 30_000 }, async () => {
  const client = new Client({ name: "godomaster-contract", version: "2.8.0" });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    cwd: repoRoot,
    env: { GODOMASTER_SKILL_ROOT: skillRoot },
    stderr: "pipe",
  }));
  try {
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map((tool) => tool.name).sort(), [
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
    ]);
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
    for (const tool of listed.tools) {
      if (launching.has(tool.name)) {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.destructiveHint, true);
        assert.equal(tool.annotations?.idempotentHint, false);
        assert.equal(tool.annotations?.openWorldHint, true);
      } else if (mutating.has(tool.name) || engine.has(tool.name) || processControl.has(tool.name)) {
        assert.equal(tool.annotations?.readOnlyHint, false);
        assert.equal(tool.annotations?.destructiveHint, true);
        assert.equal(tool.annotations?.idempotentHint, false);
        assert.equal(tool.annotations?.openWorldHint, false);
      } else {
        assert.equal(tool.annotations?.readOnlyHint, true);
        assert.equal(tool.annotations?.destructiveHint, false);
        assert.equal(tool.annotations?.idempotentHint, true);
        assert.equal(tool.annotations?.openWorldHint, false);
      }
      assert.ok(tool.outputSchema);
    }
    const searchSchema = listed.tools.find((tool) => tool.name === "godomaster_search_knowledge")?.inputSchema;
    const searchProperties = searchSchema?.properties as Record<string, { minLength?: number; maximum?: number; maxItems?: number }> | undefined;
    assert.equal(searchProperties?.query?.minLength, 2);
    assert.equal(searchProperties?.limit?.maximum, 20);
    assert.equal(searchProperties?.referenceIds?.maxItems, 64);

    const catalogResult = await client.callTool({ name: "godomaster_catalog", arguments: {} });
    assert.notEqual(catalogResult.isError, true);
    const catalogData = catalogResult.structuredContent as {
      references: Array<{ id: string; lifecycleStage: string }>;
      lifecycle: Array<{ id: string; referenceIds: string[] }>;
    };
    assert.equal(catalogData.lifecycle.length, 8);
    assert.equal(catalogData.references.length, 33);
    assert.ok(catalogData.references.every((reference) => reference.lifecycleStage));
    const allReferenceIds = catalogData.references.map((reference) => reference.id);
    const allSearch = await client.callTool({
      name: "godomaster_search_knowledge",
      arguments: { query: "game", referenceIds: allReferenceIds, limit: 20 },
    });
    assert.notEqual(allSearch.isError, true);

    const lifecycleResource = await client.readResource({ uri: "godomaster://lifecycle" });
    const lifecycleContent = lifecycleResource.contents[0];
    assert.ok(lifecycleContent && "text" in lifecycleContent);
    const lifecycleData = JSON.parse(lifecycleContent.text) as { schemaVersion: number; stages: unknown[] };
    assert.equal(lifecycleData.schemaVersion, 1);
    assert.equal(lifecycleData.stages.length, 8);

    const templates = await client.listResourceTemplates();
    assert.ok(templates.resourceTemplates.some((template) => template.uriTemplate === "godomaster://reference/{id}/section/{sectionId}"));

    const prompts = await client.listPrompts();
    assert.deepEqual(prompts.prompts.map((prompt) => prompt.name).sort(), [
      "godomaster_acceptance_report",
      "godomaster_implement_with_evidence",
      "godomaster_intake",
      "godomaster_review_change",
    ]);
    for (const name of prompts.prompts.map((prompt) => prompt.name)) {
      const args = name === "godomaster_review_change"
        ? { diff: "diff --git a/a.gd b/a.gd" }
        : name === "godomaster_acceptance_report"
          ? { task: "Save migration" }
          : undefined;
      const prompt = await client.getPrompt({ name, ...(args ? { arguments: args } : {}) });
      assert.equal(prompt.messages[0]?.role, "user");
    }

    assert.equal(toolError(await client.callTool({ name: "godomaster_get_reference", arguments: { referenceId: "missing" } })), "UNKNOWN_REFERENCE");
    assert.equal(toolError(await client.callTool({ name: "godomaster_generate_code", arguments: { templateId: "missing" } })), "UNKNOWN_TEMPLATE");
    assert.equal(toolError(await client.callTool({ name: "godomaster_search_knowledge", arguments: { query: 123 } })), "INVALID_INPUT");
    assert.equal(toolError(await client.callTool({ name: "godomaster_inspect_project_static", arguments: {} })), "PROJECT_ROOT_REQUIRED");

    const catalog = await client.callTool({ name: "godomaster_catalog", arguments: {} });
    assert.notEqual(catalog.isError, true);
  } finally {
    await client.close();
  }
});
