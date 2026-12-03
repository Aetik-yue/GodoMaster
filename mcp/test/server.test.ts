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

test("MCP stdio server exposes read-only knowledge, audit, and planning capabilities", { timeout: 30_000 }, async () => {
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

  const client = new Client({ name: "godomaster-mcp-test", version: "2.1.0" });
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
      "godomaster_search_knowledge",
      "godomaster_get_reference",
      "godomaster_get_version_info",
      "godomaster_inspect_project_static",
      "godomaster_plan_acceptance",
      "godomaster_generate_code",
    ]) {
      assert.ok(names.includes(expected), `missing tool ${expected}`);
    }
    for (const tool of tools.tools) {
      assert.equal(tool.annotations?.readOnlyHint, true);
      assert.equal(tool.annotations?.destructiveHint, false);
      assert.equal(tool.annotations?.openWorldHint, false);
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
    assert.equal(structured(version).release.version, "2.1.0");

    const audit = await client.callTool({
      name: "godomaster_inspect_project_static",
      arguments: { projectRoot },
    });
    const auditData = structured(audit);
    assert.equal(auditData.execution.godotInvoked, false);
    assert.equal(auditData.execution.testsRun, false);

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
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://catalog"));
    assert.ok(resources.resources.some((resource) => resource.uri === "godomaster://reference/14-godot-file-io"));

    const resource = await client.readResource({ uri: "godomaster://reference/14-godot-file-io" });
    const firstContent = resource.contents[0];
    assert.ok(firstContent && "text" in firstContent);
    assert.match(firstContent.text, /Save/);

    const prompts = await client.listPrompts();
    assert.ok(prompts.prompts.some((prompt) => prompt.name === "godomaster_intake"));
    const prompt = await client.getPrompt({ name: "godomaster_acceptance_report", arguments: { task: "Save migration" } });
    assert.equal(prompt.messages[0]?.role, "user");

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
