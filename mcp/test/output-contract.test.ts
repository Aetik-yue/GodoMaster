import assert from "node:assert/strict";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import {
  acceptancePlanOutputSchema,
  acceptanceEvaluationOutputSchema,
  catalogOutputSchema,
  generatedCodeOutputSchema,
  godotDetectionOutputSchema,
  managedLaunchOutputSchema,
  indexRefreshOutputSchema,
  readProjectFileOutputSchema,
  resourceGraphOutputSchema,
  processStatusOutputSchema,
  editFilesOutputSchema,
  editorStatusOutputSchema,
  installEditorBridgeOutputSchema,
  referenceOutputSchema,
  routeTaskOutputSchema,
  searchOutputSchema,
  staticAuditOutputSchema,
  versionInfoOutputSchema,
  writeCodeOutputSchema,
  createProjectOutputSchema,
} from "../src/schemas.js";

const repoRoot = resolve(import.meta.dirname, "../..");
const skillRoot = join(repoRoot, ".claude", "skills", "godomaster");
const serverEntry = join(repoRoot, "mcp", "dist", "index.js");

test("all MCP tools advertise and return schema-versioned structured output", { timeout: 30_000 }, async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "godomaster-output-contract-"));
  const externalRoot = await mkdtemp(join(tmpdir(), "godomaster-output-contract-external-"));
  const godotPath = join(externalRoot, "Godot.exe");
  await writeFile(godotPath, "fake godot", "utf8");
  if (process.platform !== "win32") await chmod(godotPath, 0o755);
  const scaffoldRoot = join(projectRoot, "new-project");
  await writeFile(join(projectRoot, "project.godot"), 'config_version=5\n\n[application]\nrun/main_scene="res://main.tscn"\n');
  await writeFile(join(projectRoot, "main.tscn"), '[gd_scene format=3]\n\n[node name="Main" type="Node2D"]\n');
  await writeFile(
    join(projectRoot, "player.gd"),
    Array.from({ length: 105 }, (_, index) => `preload("res://missing_${index}.tscn")`).join("\n"),
  );

  const client = new Client({ name: "godomaster-output-contract", version: "2.8.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntry],
    cwd: repoRoot,
    env: {
      GODOMASTER_SKILL_ROOT: skillRoot,
      GODOMASTER_PROJECT_ROOT: projectRoot,
      GODOMASTER_ENABLE_WRITES: "1",
      GODOMASTER_ENABLE_PROCESS_LAUNCH: "1",
      GODOMASTER_ENABLE_EDITOR_BRIDGE: "1",
      GODOMASTER_EDITOR_BRIDGE_PORT: "65533",
      GODOMASTER_GODOT_PATH: godotPath,
    },
    stderr: "pipe",
  });

  try {
    await client.connect(transport);
    const listed = await client.listTools();
    for (const tool of listed.tools) {
      assert.ok(tool.outputSchema && Object.keys(tool.outputSchema).length > 0, `${tool.name} has no output schema`);
    }

    const cases = [
      { name: "godomaster_catalog", args: {}, schema: catalogOutputSchema },
      { name: "godomaster_route_task", args: { task: "Save/load JSON migration" }, schema: routeTaskOutputSchema },
      { name: "godomaster_search_knowledge", args: { query: "存档", limit: 3 }, schema: searchOutputSchema },
      { name: "godomaster_get_reference", args: { referenceId: "14-godot-file-io", part: "checklist" }, schema: referenceOutputSchema },
      { name: "godomaster_get_version_info", args: { engineVersion: "4.4.1-stable" }, schema: versionInfoOutputSchema },
      { name: "godomaster_detect_godot", args: { engineVersion: "4.4.1.stable.mono" }, schema: godotDetectionOutputSchema },
      { name: "godomaster_inspect_project_static", args: { projectRoot }, schema: staticAuditOutputSchema },
      {
        name: "godomaster_plan_acceptance",
        args: {
          task: "Verify save migration",
          primaryReference: "14-godot-file-io",
          companionReferences: ["17-godot-testing"],
          engineVersion: "4.4.1-stable",
          validationDepth: "unit",
        },
        schema: acceptancePlanOutputSchema,
      },
      { name: "godomaster_generate_code", args: { templateId: "health-component" }, schema: generatedCodeOutputSchema },
      { name: "godomaster_read_project_file", args: { path: "player.gd", limit: 5 }, schema: readProjectFileOutputSchema },
      {
        name: "godomaster_create_project",
        args: {
          projectRoot: scaffoldRoot,
          projectName: "Output Contract",
          renderer: "gl_compatibility",
          engineVersion: "4.4",
          dryRun: true,
        },
        schema: createProjectOutputSchema,
      },
      {
        name: "godomaster_write_code",
        args: { files: [{ path: "scripts/contract.gd", content: "extends Node\n" }], dryRun: true },
        schema: writeCodeOutputSchema,
      },
      {
        name: "godomaster_edit_project_files",
        args: {
          operations: [{ kind: "write", path: "scripts/contract-edit.gd", content: "extends Node\n" }],
          dryRun: true,
        },
        schema: editFilesOutputSchema,
      },
      {
        name: "godomaster_launch_project",
        args: { mode: "game", dryRun: true },
        schema: managedLaunchOutputSchema,
      },
      { name: "godomaster_inspect_resource_graph", args: {}, schema: resourceGraphOutputSchema },
      { name: "godomaster_get_process_status", args: {}, schema: processStatusOutputSchema },
      { name: "godomaster_editor_status", args: {}, schema: editorStatusOutputSchema },
      {
        name: "godomaster_install_editor_bridge",
        args: { dryRun: true },
        schema: installEditorBridgeOutputSchema,
      },
      { name: "godomaster_refresh_index", args: {}, schema: indexRefreshOutputSchema },
    ] as const;

    for (const item of cases) {
      const result = await client.callTool({ name: item.name, arguments: item.args });
      assert.notEqual(result.isError, true, `${item.name} returned an error`);
      assert.ok(result.structuredContent, `${item.name} returned no structuredContent`);
      assert.equal((result.structuredContent as Record<string, unknown>).schemaVersion, 1);
      const textContent = result.content[0];
      assert.ok(textContent && textContent.type === "text");
      assert.deepEqual(JSON.parse(textContent.text), result.structuredContent);
      item.schema.parse(result.structuredContent);
    }

    const planResult = await client.callTool({
      name: "godomaster_plan_acceptance",
      arguments: {
        task: "Verify save migration",
        primaryReference: "14-godot-file-io",
        companionReferences: ["17-godot-testing"],
        engineVersion: "4.4",
        projectRoot,
      },
    });
    const plan = planResult.structuredContent as Record<string, any>;
    assert.ok(plan.preflight);
    assert.ok(plan.preflight.totalFindings > 100);
    assert.ok(plan.preflight.returnedFindingCount <= 100);
    assert.ok(plan.preflight.omittedFindingCount > 0);
    assert.ok(Array.isArray(plan.staticPrechecks));
    const evaluation = await client.callTool({
      name: "godomaster_evaluate_acceptance",
      arguments: {
        plan,
        evidence: (plan.acceptanceItems as Array<{ id: string }>).map((item) => ({
          itemId: item.id,
          status: "passed",
          summary: "Output contract fixture evidence.",
        })),
      },
    });
    assert.notEqual(evaluation.isError, true);
    acceptanceEvaluationOutputSchema.parse(evaluation.structuredContent);
  } finally {
    await client.close();
    await rm(projectRoot, { recursive: true, force: true });
    await rm(externalRoot, { recursive: true, force: true });
  }
});
