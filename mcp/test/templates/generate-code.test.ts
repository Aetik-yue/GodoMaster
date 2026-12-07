import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { buildIndex, computeIndexHash, INDEX_HASH_COVERAGE } from "../../src/index/build-index.js";
import { loadSearchAliases } from "../../src/index/search.js";
import { generateCode, listCodeTemplates, listReviewedCodeTemplates, type ReviewedCodeTemplate } from "../../src/tools/generate-code.js";
import type { CodeTemplate } from "../../src/types.js";

const execFileAsync = promisify(execFile);

const TEMPLATE_IDS = [
  "characterbody2d",
  "player-scene",
  "health-component",
  "state-machine",
  "object-pool",
  "save-json-migration",
  "concept-brief",
  "game-design-doc",
  "vertical-slice-report",
  "production-plan",
  "asset-audio-narrative-brief",
  "ux-accessibility-audit",
  "content-schema-lint-plan",
  "release-readiness-checklist",
  "launch-plan",
  "live-ops-plan",
  "rights-compliance-register",
] as const;

const skillRoot = fileURLToPath(new URL("../../../.claude/skills/godomaster", import.meta.url));
const templatesUrl = new URL("../../data/templates.json", import.meta.url);
const aliasesUrl = new URL("../../data/search-aliases.json", import.meta.url);
const mcpRoot = fileURLToPath(new URL("../..", import.meta.url));
const realIndex = await buildIndex(skillRoot);

async function readTemplates(): Promise<{ schemaVersion: number; templates: ReviewedCodeTemplate[] }> {
  return JSON.parse(await readFile(templatesUrl, "utf8")) as {
    schemaVersion: number;
    templates: ReviewedCodeTemplate[];
  };
}

function hasCodePayload(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasCodePayload);
  return Object.entries(value).some(([key, child]) => key === "code" || key === "content" || hasCodePayload(child));
}

test("templates.json contains curated code and lifecycle document templates", async () => {
  const catalog = await readTemplates();
  assert.equal(catalog.schemaVersion, 1);
  assert.deepEqual(catalog.templates.map((template) => template.id), [...TEMPLATE_IDS]);
  assert.equal(hasCodePayload(catalog), false);

  for (const template of catalog.templates) {
    assert.ok(template.title.length > 0);
    assert.ok(template.sourceReference.length > 0);
    assert.ok(template.sourceSection.length > 0);
    if (template.additionalSourceSections !== undefined) {
      assert.ok(Array.isArray(template.additionalSourceSections));
      assert.ok(template.additionalSourceSections.every((section) => section.trim().length > 0));
    }
    assert.ok(template.dependencies.length > 0);
    assert.ok(template.constraints.length > 0);
    assert.ok(template.acceptanceItemIds.length > 0);
    assert.equal(template.reviewStatus, "reviewed");
    assert.ok(template.reviewer.trim().length > 0);
    assert.match(template.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
    const reviewedHashes = Array.isArray(template.reviewedSourceHash)
      ? template.reviewedSourceHash
      : [template.reviewedSourceHash];
    assert.ok(reviewedHashes.length > 0);
    assert.ok(reviewedHashes.every((hash) => /^[a-f0-9]{64}$/.test(hash)));
    assert.ok(template.minimumVersion === null || /^\d+\.\d+/.test(template.minimumVersion));
  }
});

test("all templates resolve canonical reference sections, code blocks, and acceptance items", async () => {
  const catalog = await readTemplates();
  for (const template of catalog.templates) {
    const generated = generateCode(template.id, realIndex);
    const sourceSections = [template.sourceSection, ...(template.additionalSourceSections ?? [])];
    const expectedBlocks = sourceSections.flatMap((sourceSection) => {
      const reference = realIndex.references.find((candidate) =>
        candidate.id === template.sourceReference || candidate.path.endsWith(`/${template.sourceReference}.md`),
      );
      assert.ok(reference, `missing reference for ${template.id}`);
      const section = reference.sections.find((candidate) =>
        [candidate.id, candidate.heading, candidate.headingPath.join(" > "), candidate.headingPath.at(-1) ?? ""]
          .some((value) => value.toLowerCase() === sourceSection.toLowerCase()),
      );
      assert.ok(section, `missing section ${sourceSection} for ${template.id}`);
      const blocks = template.includeAllCodeBlocks
        ? section.codeBlocks.filter((block) => ["gdscript", "gd"].includes(block.language.toLowerCase()))
        : section.codeBlocks.slice(0, 1);
      assert.ok(blocks.length > 0, `missing code block for ${template.id}`);
      return blocks.map((block) => ({ reference, section, block, prefix: kindPrefix(template.kind) }));
    });

    assert.equal(generated.sources.length, expectedBlocks.length, template.id);
    assert.deepEqual(generated.source, generated.sources[0], template.id);
    for (let sourceIndex = 0; sourceIndex < expectedBlocks.length; sourceIndex += 1) {
      const source = generated.sources[sourceIndex];
      const expected = expectedBlocks[sourceIndex];
      assert.ok(source && expected, `${template.id} is missing source ${sourceIndex}`);
      assert.equal(source.referenceId, expected.reference.id);
      assert.equal(source.sectionId, expected.section.id);
      assert.equal(source.lineStart, expected.block.lineStart);
      assert.equal(source.lineEnd, expected.block.lineEnd);
      assert.equal(source.contentHash, expected.block.contentHash);
      assert.ok(
        generated.code.includes(`${expected.reference.path}:${expected.block.lineStart}-${expected.block.lineEnd}`),
        `${template.id} code is missing a source comment`,
      );
    }

    const expectedCode = expectedBlocks
      .map(({ reference, section, block, prefix }) => {
        const source = `Source: ${reference.path}:${block.lineStart}-${block.lineEnd} (${section.headingPath.join(" > ")})`;
        const comment = template.kind === "document" ? `<!-- ${source} -->` : `${prefix} ${source}`;
        return `${comment}\n${block.content}`;
      })
      .join("\n\n");
    assert.equal(generated.code, expectedCode);
    assert.equal(generated.language, expectedBlocks[0]?.block.language);
    assert.equal(generated.written, false);
    assert.equal(generated.reviewStatus, "reviewed");
    assert.equal(generated.reviewWarning, undefined);
    const reviewedHashes = Array.isArray(template.reviewedSourceHash)
      ? template.reviewedSourceHash
      : [template.reviewedSourceHash];
    assert.deepEqual(generated.sources.map((source) => source.contentHash), reviewedHashes, template.id);
    assert.deepEqual(generated.constraints, template.constraints);
    assert.deepEqual(generated.dependencies, template.dependencies);
    assert.deepEqual(generated.acceptanceItemIds, template.acceptanceItemIds);

    const reference = realIndex.references.find((candidate) => candidate.id === generated.source.referenceId);
    assert.ok(reference);
    for (const acceptanceId of generated.acceptanceItemIds) {
      assert.ok(
        reference.checklist.some((item) => item.id === acceptanceId),
        `${template.id} references unknown acceptance item ${acceptanceId}`,
      );
    }
  }
});

function sectionMatchesSource(
  reference: { id: string; path: string },
  section: { id: string; heading: string; headingPath: string[] },
  sourceReference: string,
  sourceSection: string,
): boolean {
  const normalizedReference = sourceReference.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  const referenceMatches =
    reference.id.toLowerCase() === normalizedReference ||
    reference.path.toLowerCase() === normalizedReference ||
    reference.path.split("/").at(-1)?.replace(/\.md$/i, "").toLowerCase() === normalizedReference;
  const normalizedSection = sourceSection.trim().toLowerCase();
  return (
    referenceMatches &&
    [section.id, section.heading, section.headingPath.join(" > "), section.headingPath.at(-1) ?? ""].some(
      (candidate) => candidate.toLowerCase() === normalizedSection,
    )
  );
}

function kindPrefix(kind: CodeTemplate["kind"]): string {
  if (kind === "shader") return "//";
  if (kind === "scene" || kind === "config") return ";";
  return "#";
}

test("generateCode extracts current code from the index at runtime instead of embedding it", async () => {
  const runtimeIndex = structuredClone(realIndex);
  const reference = runtimeIndex.references.find((candidate) => candidate.id === "03-gdscript-pro");
  assert.ok(reference);
  const section = reference.sections.find((candidate) => candidate.heading === "CharacterBody2D Movement");
  assert.ok(section);
  const block = section.codeBlocks[0];
  assert.ok(block);
  block.content = "extends CharacterBody2D\n# runtime-index-sentinel\n";
  block.contentHash = "runtime-hash";

  const generated = generateCode("characterbody2d", runtimeIndex);

  assert.equal(generated.code, `# Source: ${reference.path}:${block.lineStart}-${block.lineEnd} (${section.headingPath.join(" > ")})\n${block.content}`);
  assert.equal(generated.source.contentHash, "runtime-hash");
  assert.match(generated.code, /runtime-index-sentinel/);
  assert.equal(generated.reviewStatus, "needs_fix");
  assert.match(generated.reviewWarning ?? "", /does not match reviewedSourceHash/);
  assert.equal(generated.written, false);
});

test("save-json-migration concatenates the save manager and JSON helpers in metadata order", () => {
  const generated = generateCode("save-json-migration", realIndex);
  assert.equal(generated.sources.length, 2);
  assert.equal(generated.source.sectionId, "complete-save-manager");
  assert.equal(generated.sources[1]?.sectionId, "save-load-json-helpers");
  assert.match(generated.code, /func save_game\(/);
  assert.match(generated.code, /func save_json\(/);
  assert.match(generated.code, /func load_json\(/);
  assert.ok(generated.code.indexOf("func save_game(") < generated.code.indexOf("func save_json("));
  assert.ok(generated.code.indexOf("func save_json(") < generated.code.indexOf("func load_json("));
  assert.equal((generated.code.match(/^func _ready\(/gm) ?? []).length, 1);
  assert.equal((generated.code.match(/^# Source: /gm) ?? []).length, 2);
  assert.equal(generated.language, "gdscript");
});

test("state-machine includes both canonical StateMachine and State code blocks", () => {
  const generated = generateCode("state-machine", realIndex);
  assert.equal(generated.sources.length, 2);
  assert.match(generated.code, /^class_name StateMachine$/m);
  assert.match(generated.code, /^class_name State$/m);
  assert.equal((generated.code.match(/^# Source: /gm) ?? []).length, 2);
});

test("object-pool uses the canonical performance pool without visibility-based availability", () => {
  const generated = generateCode("object-pool", realIndex);
  assert.equal(generated.source.referenceId, "13-godot-performance");
  assert.equal(generated.source.sectionId, "object-pooling");
  assert.match(generated.code, /var available: Array\[Node\]/);
  assert.match(generated.code, /var in_use: Array\[Node\]/);
  assert.match(generated.code, /func acquire\(\) -> Node:/);
  assert.match(generated.code, /func release\(obj: Node\) -> bool:/);
  assert.doesNotMatch(generated.code, /if[^\n]*\bvisible\b/);
});

test("generateCode is read-only for the catalog, index, and working directory", async () => {
  const catalogBefore = await readFile(templatesUrl, "utf8");
  const catalogStatBefore = await stat(templatesUrl);
  const dataEntriesBefore = await readdir(new URL("../../data/", import.meta.url));
  const indexBefore = structuredClone(realIndex);

  for (const templateId of TEMPLATE_IDS) {
    const generated = generateCode(templateId, realIndex);
    assert.equal(generated.written, false);
  }

  assert.equal(await readFile(templatesUrl, "utf8"), catalogBefore);
  assert.equal((await stat(templatesUrl)).mtimeMs, catalogStatBefore.mtimeMs);
  assert.deepEqual(await readdir(new URL("../../data/", import.meta.url)), dataEntriesBefore);
  assert.deepEqual(realIndex, indexBefore);
});

test("generateCode fails clearly for unknown templates and missing canonical sources", async () => {
  assert.throws(() => generateCode("not-a-template", realIndex), /Unknown code template/);

  const missingReference = structuredClone(realIndex);
  missingReference.references = missingReference.references.filter((reference) => reference.id !== "03-gdscript-pro");
  assert.throws(() => generateCode("characterbody2d", missingReference), /source reference was not found/);

  const missingSection = structuredClone(realIndex);
  const reference = missingSection.references.find((candidate) => candidate.id === "03-gdscript-pro");
  assert.ok(reference);
  reference.sections = reference.sections.filter((section) => section.heading !== "CharacterBody2D Movement");
  assert.throws(() => generateCode("characterbody2d", missingSection), /source section was not found/);

  const missingBlock = structuredClone(realIndex);
  const blockReference = missingBlock.references.find((candidate) => candidate.id === "03-gdscript-pro");
  const blockSection = blockReference?.sections.find((section) => section.heading === "CharacterBody2D Movement");
  assert.ok(blockSection);
  blockSection.codeBlocks = [];
  assert.throws(() => generateCode("characterbody2d", missingBlock), /no code block/);

  const missingAdditionalSection = structuredClone(realIndex);
  const saveReference = missingAdditionalSection.references.find((candidate) => candidate.id === "14-godot-file-io");
  assert.ok(saveReference);
  saveReference.sections = saveReference.sections.filter((section) => section.heading !== "Save/Load JSON Helpers");
  assert.throws(() => generateCode("save-json-migration", missingAdditionalSection), /source section was not found/);

  const missingAdditionalBlock = structuredClone(realIndex);
  const helperReference = missingAdditionalBlock.references.find((candidate) => candidate.id === "14-godot-file-io");
  assert.ok(helperReference);
  const helperSection = helperReference.sections.find((section) => section.heading === "Save/Load JSON Helpers");
  assert.ok(helperSection);
  helperSection.codeBlocks = [];
  assert.throws(() => generateCode("save-json-migration", missingAdditionalBlock), /no code block/);
});

test("a changed secondary source block also invalidates the template review", () => {
  const runtimeIndex = structuredClone(realIndex);
  const reference = runtimeIndex.references.find((candidate) => candidate.id === "03-gdscript-pro");
  const section = reference?.sections.find((candidate) => candidate.heading === "State Machine");
  const secondBlock = section?.codeBlocks[1];
  assert.ok(secondBlock);
  secondBlock.contentHash = "0".repeat(64);

  const generated = generateCode("state-machine", runtimeIndex);
  assert.equal(generated.reviewStatus, "needs_fix");
  assert.match(generated.reviewWarning ?? "", /state-machine/);
});

test("template and alias caches refresh when file fingerprints change", async () => {
  const directory = await mkdtemp(join(tmpdir(), "godomaster cache 刷新 "));
  try {
    const templatePath = join(directory, "templates.json");
    const aliasPath = join(directory, "aliases.json");
    const templateData = await readTemplates();
    await writeFile(templatePath, JSON.stringify(templateData));
    await writeFile(aliasPath, JSON.stringify({ version: 1, aliases: { cache: ["first"] } }));
    const templateUrl = pathToFileURL(templatePath);
    const aliasUrl = pathToFileURL(aliasPath);

    assert.equal(listReviewedCodeTemplates(templateUrl)[0]?.title, templateData.templates[0]?.title);
    assert.deepEqual(loadSearchAliases(aliasUrl).aliases.cache, ["first"]);
    assert.equal("reviewer" in (listCodeTemplates(templateUrl)[0] ?? {}), false);

    templateData.templates[0]!.title = "Refreshed Template Title";
    await writeFile(templatePath, JSON.stringify(templateData));
    await writeFile(aliasPath, JSON.stringify({ version: 1, aliases: { cache: ["second"] } }));

    assert.equal(listReviewedCodeTemplates(templateUrl)[0]?.title, "Refreshed Template Title");
    assert.deepEqual(loadSearchAliases(aliasUrl).aliases.cache, ["second"]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("indexHash covers templates and aliases and fails closed when required data is invalid", async () => {
  const directory = await mkdtemp(join(tmpdir(), "godomaster index hash "));
  try {
    const templatePath = join(directory, "templates.json");
    const aliasPath = join(directory, "aliases.json");
    const templateData = await readTemplates();
    await writeFile(templatePath, JSON.stringify(templateData));
    await writeFile(aliasPath, JSON.stringify({ version: 1, aliases: { cache: ["first"] } }));
    const options = { templateUrl: pathToFileURL(templatePath), aliasesUrl: pathToFileURL(aliasPath) };

    const first = await buildIndex(skillRoot, options);
    const firstRuntimeHash = computeIndexHash(
      first,
      listReviewedCodeTemplates(options.templateUrl),
      loadSearchAliases(options.aliasesUrl),
    );
    assert.equal(firstRuntimeHash, first.stats.indexHash);

    templateData.templates[0]!.title = "Hash Coverage Changed";
    await writeFile(templatePath, JSON.stringify(templateData));
    const templateChanged = await buildIndex(skillRoot, options);
    const templateRuntimeHash = computeIndexHash(
      templateChanged,
      listReviewedCodeTemplates(options.templateUrl),
      loadSearchAliases(options.aliasesUrl),
    );
    assert.notEqual(templateRuntimeHash, firstRuntimeHash);
    assert.notEqual(templateChanged.stats.indexHash, first.stats.indexHash);

    await writeFile(aliasPath, JSON.stringify({ version: 1, aliases: { cache: ["second"] } }));
    const aliasChanged = await buildIndex(skillRoot, options);
    const aliasRuntimeHash = computeIndexHash(
      aliasChanged,
      listReviewedCodeTemplates(options.templateUrl),
      loadSearchAliases(options.aliasesUrl),
    );
    assert.notEqual(aliasRuntimeHash, templateRuntimeHash);
    assert.notEqual(aliasChanged.stats.indexHash, templateChanged.stats.indexHash);
    assert.match(INDEX_HASH_COVERAGE, /templates/);
    assert.match(INDEX_HASH_COVERAGE, /aliases/);

    await writeFile(templatePath, "not json");
    await writeFile(aliasPath, "not json");
    await assert.rejects(() => buildIndex(skillRoot, options), /Required code templates could not be loaded/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("release metadata lookup stays inside the explicit repository/plugin roots", async () => {
  const directory = await mkdtemp(join(tmpdir(), "godomaster release roots "));
  try {
    const repositoryRoot = join(directory, "repository root");
    const fixtureSkillRoot = join(repositoryRoot, ".claude", "skills", "godomaster");
    await mkdir(join(fixtureSkillRoot, "references"), { recursive: true });
    await mkdir(join(repositoryRoot, ".claude-plugin"), { recursive: true });
    await writeFile(
      join(fixtureSkillRoot, "SKILL.md"),
      "---\nname: fixture\ndescription: Godot 4.3–4.6 fixture\n---\n# Fixture\n",
    );
    await writeFile(join(fixtureSkillRoot, "references", "00-workflow-and-versioning.md"), "# Workflow\n");
    await writeFile(join(directory, "skill.json"), JSON.stringify({ version: "99.0.0" }));
    await writeFile(
      join(repositoryRoot, ".claude-plugin", "plugin.json"),
      JSON.stringify({ name: "fixture", version: "7.8.9" }),
    );

    const pluginIndex = await buildIndex(fixtureSkillRoot);
    assert.equal(pluginIndex.release.version, "7.8.9");
    assert.equal(pluginIndex.release.source, "plugin.json");

    await rm(join(repositoryRoot, ".claude-plugin", "plugin.json"));
    const fallbackIndex = await buildIndex(fixtureSkillRoot);
    assert.equal(fallbackIndex.release.source, "SKILL.md");
    assert.ok(fallbackIndex.warnings.some((warning) => warning.includes("falls back to SKILL.md")));

    await writeFile(join(repositoryRoot, "skill.json"), JSON.stringify({ version: "8.8.8" }));
    const repositoryIndex = await buildIndex(fixtureSkillRoot);
    assert.equal(repositoryIndex.release.version, "8.8.8");
    assert.equal(repositoryIndex.release.source, "skill.json");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("packed package passes real stdio smoke from an unrelated non-ASCII cwd", { timeout: 120_000 }, async () => {
  const packRoot = await mkdtemp(join(tmpdir(), "godomaster packed smoke "));
  const directory = await mkdtemp(join(tmpdir(), "godomaster packed 打包 "));
  try {
    const installedPackage = join(packRoot, "installed package");
    const copiedRepository = join(directory, "repository root 仓库");
    const copiedSkill = join(copiedRepository, ".claude", "skills", "godomaster");
    await mkdir(installedPackage, { recursive: true });
    await cp(skillRoot, copiedSkill, { recursive: true });
    await cp(join(mcpRoot, "..", "skill.json"), join(copiedRepository, "skill.json"));

    const npmCli = process.env.npm_execpath ?? join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    const { stdout } = await execFileAsync(
      process.execPath,
      [npmCli, "pack", "--json", "--pack-destination", packRoot],
      { cwd: mcpRoot, maxBuffer: 4 * 1024 * 1024 },
    );
    const jsonStart = stdout.indexOf("[");
    assert.ok(jsonStart >= 0, `npm pack did not return JSON: ${stdout}`);
    const packed = JSON.parse(stdout.slice(jsonStart)) as Array<{ filename: string }>;
    const tarball = packed[0]?.filename;
    assert.ok(tarball);
    await execFileAsync("tar", ["-xzf", tarball, "-C", "installed package", "--strip-components=1"], { cwd: packRoot });
    await symlink(
      join(mcpRoot, "node_modules"),
      join(installedPackage, "node_modules"),
      process.platform === "win32" ? "junction" : "dir",
    );

    const smokeScript = join(mcpRoot, "test", "packed-smoke.mjs");
    const result = await execFileAsync(process.execPath, [smokeScript, installedPackage, copiedSkill], {
      cwd: directory,
      maxBuffer: 4 * 1024 * 1024,
    });
    assert.match(result.stdout, /Packed stdio smoke passed/);
    assert.match(result.stdout, /Canonical skill SHA-256 tree hash: [a-f0-9]{64}/);
  } finally {
    await rm(directory, { recursive: true, force: true });
    await rm(packRoot, { recursive: true, force: true });
  }
});
