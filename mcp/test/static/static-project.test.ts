import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { inspectProjectStatic } from "../../src/static-project.js";
import type { SkillIndex } from "../../src/types.js";

function emptyIndex(): SkillIndex {
  return {
    release: {
      name: "Godot",
      version: "4.4",
      source: "test",
      documentationRange: { min: "4.4", max: "4.4", source: "test" },
      validationEvidence: [],
      limitations: [],
    },
    lifecycle: [],
    references: [],
    routes: [],
    capabilities: [],
    templates: [],
    searchAliases: { version: 1, aliases: {} },
    freshness: { builtAt: "2026-01-01T00:00:00.000Z", sourceFileCount: 0, sourceFingerprint: "test" },
    warnings: [],
    stats: { referenceCount: 0, checklistItemCount: 0, codeBlockCount: 0, indexHash: "test" },
  };
}

async function makeProject(t: test.TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-static-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function put(root: string, path: string, content: string | Buffer): Promise<void> {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

function findingIds(output: Awaited<ReturnType<typeof inspectProjectStatic>>): string[] {
  return output.findings.map((finding) => finding.ruleId);
}

function assertSummaryMatchesFindings(
  output: Awaited<ReturnType<typeof inspectProjectStatic>>,
): void {
  const retained = { pass: 0, fail: 0, warn: 0, info: 0 };
  for (const finding of output.findings) retained[finding.status] += 1;
  assert.deepEqual(output.pageSummary, retained);
  assert.deepEqual(output.summary, {
    pass: retained.pass + output.omittedByStatus.pass,
    fail: retained.fail + output.omittedByStatus.fail,
    warn: retained.warn + output.omittedByStatus.warn,
    info: retained.info + output.omittedByStatus.info,
  });
  assert.equal(
    Object.values(output.omittedByStatus).reduce((total, count) => total + count, 0),
    output.omittedFindingCount,
  );
}

test("static audit reports missing project, main scene, autoload, preload, and ExtResource paths", async (t) => {
  const root = await makeProject(t);
  await put(
    root,
    "project.godot",
    [
      "config_version=5",
      "",
      "[application]",
      'run/main_scene="res://scenes/missing-main.tscn"',
      "",
      "[autoload]",
      'SaveManager="*res://scripts/missing-save.gd"',
      "",
    ].join("\n"),
  );
  await put(root, "scripts/player.gd", 'const PlayerScene = preload("res://scenes/missing-player.tscn")\n');
  await put(
    root,
    "scenes/level.tscn",
    '[gd_scene format=3]\n\n[ext_resource type="Texture2D" path="res://art/missing.png" id="1"]\n',
  );

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");

  assert.ok(findingIds(output).includes("project.main_scene.missing"));
  assert.ok(findingIds(output).includes("project.autoload.missing"));
  assert.ok(findingIds(output).includes("resource.load.missing"));
  assert.ok(findingIds(output).includes("scene.ext_resource.missing"));
  assertSummaryMatchesFindings(output);
  assert.equal(output.omittedFindingCount, 0);
  assert.equal(output.coverage.resultLimitReached, false);
  assert.equal(output.execution.godotInvoked, false);
  assert.equal(output.execution.testsRun, false);
});

test("static audit checks tres, ResourceLoader, and export_file resource references", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  await put(
    root,
    "resources/missing.tres",
    '[gd_resource type="Resource" format=3]\n\n[ext_resource type="Script" path="res://scripts/missing.gd" id="1"]\n',
  );
  await put(
    root,
    "scripts/loader.gd",
    'const scene = ResourceLoader.load("res://scenes/missing.tscn")\n# @export_file("res://art/commented.png") var ignored: Texture2D\n@export_file("res://art/missing.png") var texture: Texture2D\n',
  );

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  assert.ok(findingIds(output).includes("resource.ext_resource.missing"));
  assert.ok(findingIds(output).includes("resource.load.missing"));
  assert.ok(findingIds(output).includes("resource.export_file.missing"));
  assert.equal(output.findings.some((finding) => finding.evidence === "res://art/commented.png"), false);
});

test("static audit reports a missing project.godot without throwing", async (t) => {
  const root = await makeProject(t);
  const output = await inspectProjectStatic(root, emptyIndex());
  assert.ok(findingIds(output).includes("project.godot.missing"));
  assert.equal(output.findings.some((finding) => finding.ruleId === "project.godot.missing" && finding.status === "fail"), true);
  assert.equal(output.execution.godotInvoked, false);
});

test("static audit accepts only config_version 5 and warns for newer versions", async (t) => {
  const root = await makeProject(t);
  const cases = [
    { value: "5", ruleId: "project.godot.config", status: "pass" },
    { value: "4", ruleId: "project.godot.config_version", status: "fail" },
    { value: "6", ruleId: "project.godot.config_version", status: "warn" },
    { value: "five", ruleId: "project.godot.config_version", status: "fail" },
  ] as const;

  for (const entry of cases) {
    await put(root, "project.godot", `config_version=${entry.value}\n`);
    const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
    assert.equal(output.findings.find((finding) => finding.ruleId === entry.ruleId)?.status, entry.status, entry.value);
  }
});

test("static audit declares GDScript-oriented limitations and excludes C#", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  assert.equal(output.limitations.some((limitation) => limitation.includes("GDScript-oriented")), true);
  assert.equal(output.limitations.some((limitation) => limitation.includes("C#")), true);
});

test("static audit degrades dynamic resource and scene paths to warnings", async (t) => {
  const root = await makeProject(t);
  await put(root, "main.tscn", '[gd_scene format=3]\n');
  await put(
    root,
    "project.godot",
    'config_version=5\n\n[application]\nrun/main_scene="res://main.tscn"\n',
  );
  await put(
    root,
    "scripts/loader.gd",
    'func load_level(name: String) -> Resource:\n    return load("res://scenes/" + name + ".tscn")\n',
  );
  await put(
    root,
    "scenes/dynamic.tscn",
    '[gd_scene format=3]\n\n[ext_resource type="Texture2D" path="res://art/${skin}.png" id="1"]\n',
  );

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  const dynamic = output.findings.filter((finding) => finding.ruleId.endsWith(".dynamic"));

  assert.ok(dynamic.some((finding) => finding.ruleId === "resource.dynamic" && finding.status === "warn"));
  assert.ok(dynamic.some((finding) => finding.ruleId === "scene.ext_resource.dynamic" && finding.status === "warn"));
  assert.equal(
    output.findings.some((finding) => /^(resource|scene\.ext_resource)/.test(finding.ruleId) && finding.ruleId.endsWith(".missing")),
    false,
  );
});

test("static audit detects duplicate class_name declarations but ignores comments", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  await put(root, "scripts/a.gd", "class_name Player\nextends Node\n");
  await put(root, "scripts/b.gd", "# class_name Player\nclass_name Player\nextends Node\n");
  await put(root, "scripts/c.gd", "class_name Other\nextends Node\n");

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  const duplicates = output.findings.filter((finding) => finding.ruleId === "class_name.duplicate");

  assert.equal(duplicates.length, 1);
  assert.equal(duplicates[0]?.status, "fail");
  assert.equal(duplicates[0]?.file, "scripts/b.gd");
  assert.match(duplicates[0]?.evidence ?? "", /scripts\/a\.gd:1/);
});

test("static audit enforces fog renderer compatibility only when shader use is proven", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", 'config_version=5\n\n[application]\nrun/main_scene="res://scenes/fog.tscn"\n\n[autoload]\nExample="*res://scripts/example.gd"\n\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n');
  await put(root, "shaders/fog.gdshader", "shader_type spatial;\nrender_mode unshaded;\n");
  await put(root, "shaders/custom_fog.gdshader", "shader_type fog;\n\nvoid fog():\n    ALBEDO = vec3(0.8);\n");
  await put(root, "shaders/unused_fog.gdshader", "shader_type fog;\n\nvoid fog():\n    ALBEDO = vec3(0.2);\n");
  await put(root, "shaders/orphan_fog.gdshader", "shader_type fog;\n\nvoid fog():\n    ALBEDO = vec3(0.4);\n");
  await put(root, "shaders/string_fog.gdshader", "shader_type fog;\n\nvoid fog():\n    ALBEDO = vec3(0.6);\n");
  await put(root, "scripts/example.gd", 'extends Node\nconst EXAMPLE := "res://shaders/string_fog.gdshader"\n');
  await put(
    root,
    "scenes/fog.tscn",
    '[gd_scene format=3]\n\n[ext_resource type="Shader" path="res://shaders/custom_fog.gdshader" id="1"]\n',
  );
  await put(
    root,
    "scenes/orphan.tscn",
    '[gd_scene format=3]\n\n[ext_resource type="Shader" path="res://shaders/orphan_fog.gdshader" id="1"]\n',
  );

  const compatibility = await inspectProjectStatic(root, emptyIndex(), "4.4");
  const conflict = compatibility.findings.find(
    (finding) => finding.ruleId === "renderer.shader_fog" && finding.file === "shaders/custom_fog.gdshader",
  );
  assert.equal(conflict?.status, "fail");
  assert.match(conflict?.message ?? "", /Compatibility|gl_compatibility/);
  const unused = compatibility.findings.find(
    (finding) => finding.ruleId === "renderer.shader_fog" && finding.file === "shaders/unused_fog.gdshader",
  );
  assert.equal(unused?.status, "info");
  assert.match(unused?.message ?? "", /no static resource reference proves it is used/);
  const orphan = compatibility.findings.find(
    (finding) => finding.ruleId === "renderer.shader_fog" && finding.file === "shaders/orphan_fog.gdshader",
  );
  assert.equal(orphan?.status, "warn");
  assert.match(orphan?.message ?? "", /reachability/);
  const stringOnly = compatibility.findings.find(
    (finding) => finding.ruleId === "renderer.shader_fog" && finding.file === "shaders/string_fog.gdshader",
  );
  assert.equal(stringOnly?.status, "warn");
  assert.match(stringOnly?.message ?? "", /reachability/);

  await put(root, "project.godot", 'config_version=5\n\n[application]\nrun/main_scene="res://scenes/fog.tscn"\n\n[autoload]\nExample="*res://scripts/example.gd"\n\n[rendering]\nrenderer/rendering_method="forward_plus"\n');
  const forward = await inspectProjectStatic(root, emptyIndex(), "4.4");
  assert.equal(
    forward.findings.find(
      (finding) => finding.ruleId === "renderer.shader_fog" && finding.file === "shaders/custom_fog.gdshader",
    )?.status,
    "pass",
  );
});

test("static audit does not assume Forward+ when the renderer is unknown", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", 'config_version=5\n\n[application]\nrun/main_scene="res://scenes/fog.tscn"\n');
  await put(root, "shaders/custom_fog.gdshader", "shader_type fog;\n\nvoid fog():\n    ALBEDO = vec3(0.8);\n");
  await put(
    root,
    "scenes/fog.tscn",
    '[gd_scene format=3]\n\n[ext_resource type="Shader" path="res://shaders/custom_fog.gdshader" id="1"]\n',
  );

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  const fog = output.findings.find((finding) => finding.ruleId === "renderer.shader_fog");
  assert.equal(fog?.status, "warn");
  assert.equal(fog?.evidence, "rendering_method=unknown");
  assert.match(fog?.message ?? "", /missing or unrecognized/);
});

test("static audit enforces the file-count limit", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  for (let batch = 0; batch < 21; batch += 1) {
    await Promise.all(
      Array.from({ length: 100 }, (_, offset) => {
        const number = batch * 100 + offset;
        return put(root, `scripts/script_${String(number).padStart(4, "0")}.gd`, "extends Node\n");
      }),
    );
  }
  await put(root, "scripts/script_2000.gd", "extends Node\n");

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");

  assert.equal(output.stats.filesScanned, 2_000);
  assert.equal(output.stats.truncated, true);
  assert.ok(findingIds(output).includes("audit.file_limit"));
  assert.equal(output.stats.filesScanned <= 2_000, true);
  assert.equal(output.coverage.filesScanned, output.stats.filesScanned);
  assert.equal(output.coverage.filesSkipped, output.stats.filesSkipped);
  assert.equal(output.coverage.truncated, true);
  assertSummaryMatchesFindings(output);
});

test("static audit paginates findings beyond the 500-item page cap", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  await put(
    root,
    "scripts/many.gd",
    Array.from(
      { length: 510 },
      (_, index) => `preload("res://missing_${index}.tscn")`,
    ).join("\n"),
  );

  const first = await inspectProjectStatic(root, emptyIndex(), "4.4", { limit: 500 });
  const collected = [...first.findings];
  let offset = first.nextOffset;
  while (offset !== undefined) {
    const page = await inspectProjectStatic(root, emptyIndex(), "4.4", { limit: 500, offset });
    assert.equal(page.resultFingerprint, first.resultFingerprint);
    collected.push(...page.findings);
    offset = page.nextOffset;
  }

  assert.ok(first.findings.length <= 500);
  assert.equal(first.nextOffset, first.findings.length);
  assert.equal(first.resultTruncation.characterLimitReached, true);
  assert.equal(first.coverage.resultLimitReached, true);
  assert.equal(first.summary.fail, 510);
  assert.ok(first.omittedByStatus.fail > 0);
  assert.equal(first.findings[0]?.status, "fail");
  assert.equal(collected.filter((finding) => finding.status === "fail").length, 510);
  assertSummaryMatchesFindings(first);
});

test("static audit character budget reports truncation metadata and a continuation offset", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  const dynamicArgument = `"res://scenes/" + "${"x".repeat(120)}" + ".tscn"`;
  await put(
    root,
    "scripts/dynamic.gd",
    Array.from({ length: 120 }, () => `load(${dynamicArgument})`).join("\n"),
  );

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");

  assert.ok(output.findings.length < 500);
  assert.ok(output.findings.every((finding) => finding.ruleId !== "audit.result_limit"));
  assert.ok(output.omittedFindingCount > 0);
  assert.equal(output.coverage.resultLimitReached, true);
  assert.equal(output.coverage.truncated, true);
  assert.equal(output.resultTruncation.characterLimitReached, true);
  assert.equal(output.nextOffset, output.findings.length);
  assert.ok(JSON.stringify(output.findings).length <= 24_000);
  assert.ok(output.omittedByStatus.warn > 0);
  assertSummaryMatchesFindings(output);
});

test("static audit does not follow escaping paths or inspect blocked and binary content", async (t) => {
  const root = await makeProject(t);
  const outside = join(root, "..", `${basename(root)}-outside.gd`);
  t.after(() => rm(outside, { force: true }));
  await writeFile(outside, "class_name OutsideSecret\n");
  await put(root, "project.godot", 'config_version=5\n\n[application]\nrun/main_scene="res://../' + basename(outside) + '"\n');
  await put(root, ".godot/ignored.gd", "class_name OutsideSecret\n");
  await put(root, "scripts/binary.gd", Buffer.from([0, 1, 2, 3]));

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");

  assert.ok(findingIds(output).includes("project.main_scene.unsafe"));
  assert.equal(output.findings.some((finding) => finding.ruleId === "class_name.duplicate"), false);
  assert.ok(output.stats.filesSkipped >= 2);
});

test("static audit requires an exact engineVersion for pass/fail API checks", async (t) => {
  const root = await makeProject(t);
  await put(
    root,
    "project.godot",
    'config_version=5\n\n[application]\nconfig/features=PackedStringArray("4.3", "GL Compatibility")\n',
  );
  await put(
    root,
    "scripts/versioned.gd",
    [
      '# load("res://missing-comment.gd")',
      `var note := 'load("res://missing-string.gd")'`,
      "@export_storage var hidden_value := 1",
      "",
    ].join("\n"),
  );

  const inferred = await inspectProjectStatic(root, emptyIndex());
  const versionFinding = inferred.findings.find((finding) => finding.ruleId === "version.sensitive_api");
  assert.equal(versionFinding?.status, "info");
  assert.match(versionFinding?.message ?? "", /exact engineVersion was not supplied/);
  assert.match(versionFinding?.message ?? "", /minimum\/target version/);
  assert.equal(inferred.findings.some((finding) => finding.ruleId.startsWith("resource.")), false);

  await put(
    root,
    "project.godot",
    'config_version=5\n\n[application]\nconfig/features=PackedStringArray("4.4", "GL Compatibility")\n',
  );
  const invalid = await inspectProjectStatic(root, emptyIndex(), "not-a-version");
  assert.equal(invalid.findings.find((finding) => finding.ruleId === "version.engine_version.invalid")?.status, "warn");
  assert.equal(invalid.findings.find((finding) => finding.ruleId === "version.sensitive_api")?.status, "info");

  const older = await inspectProjectStatic(root, emptyIndex(), "4.3-stable");
  assert.equal(older.findings.find((finding) => finding.ruleId === "version.sensitive_api")?.status, "fail");

  const overridden = await inspectProjectStatic(root, emptyIndex(), "4.4.1-stable");
  assert.equal(overridden.findings.find((finding) => finding.ruleId === "version.sensitive_api")?.status, "pass");
});

test("static audit does not infer version requirements from broad capability labels", async (t) => {
  const root = await makeProject(t);
  await put(
    root,
    "project.godot",
    'config_version=5\n\n[application]\nconfig/features=PackedStringArray("4.3", "GL Compatibility")\n',
  );
  await put(
    root,
    "scripts/navigation.gd",
    "extends Node\n\nvar avoidance := true\nvar agent := NavigationAgent3D.new()\n",
  );
  const index = emptyIndex();
  index.capabilities.push({
    id: "navigation-agent-avoidance",
    label: "NavigationAgent avoidance",
    rawMinimum: "4.4",
    minimumVersion: "4.4.0",
    fallback: "Disable built-in avoidance.",
    verificationRequired: "Navigation scene test",
    sourceLine: 20,
  });

  const output = await inspectProjectStatic(root, index, "4.3-stable");
  assert.equal(output.findings.some((finding) => finding.ruleId === "version.sensitive_api"), false);
});

test("static audit ignores fog shader declarations inside comments", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", 'config_version=5\n\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n');
  await put(root, "shaders/commented.gdshader", "// shader_type fog;\n/* shader_type fog; */\nshader_type spatial;\n");

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  assert.equal(output.findings.some((finding) => finding.ruleId === "renderer.shader_fog"), false);
});

test("static audit accepts valid .godot gitignore patterns and validates export presets", async (t) => {
  const root = await makeProject(t);
  await put(root, "project.godot", "config_version=5\n");
  await put(root, "export_presets.cfg", "[preset.0]\n\n[preset.1]\n");
  const godotPatterns = [
    ".godot",
    ".godot/",
    "/.godot",
    "/.godot/",
    "**/.godot",
    "**/.godot/",
    ".godot/*",
    ".godot/**",
    "**/.godot/*",
    "**/.godot/**",
  ];

  for (const pattern of godotPatterns) {
    await put(root, ".gitignore", `${pattern}\n*.import\nexport_presets.cfg\n`);
    const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
    assert.equal(output.findings.find((finding) => finding.ruleId === "project.gitignore")?.status, "pass", pattern);
  }

  await put(root, ".gitignore", "!.godot/\n*.import\nexport_presets.cfg\n");
  const negated = await inspectProjectStatic(root, emptyIndex(), "4.4");
  assert.equal(negated.findings.find((finding) => finding.ruleId === "project.gitignore")?.status, "warn");

  const output = await inspectProjectStatic(root, emptyIndex(), "4.4");
  const presets = output.findings.find((finding) => finding.ruleId === "project.export_presets");
  assert.equal(presets?.status, "pass");
  assert.match(presets?.message ?? "", /2 export preset/);
});
