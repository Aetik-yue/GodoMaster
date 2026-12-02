import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildIndex } from "../../src/index/build-index.js";
import { generateCode } from "../../src/tools/generate-code.js";
import type { CodeTemplate, SkillIndex } from "../../src/types.js";

const TEMPLATE_IDS = [
  "characterbody2d",
  "player-scene",
  "health-component",
  "state-machine",
  "object-pool",
  "save-json-migration",
] as const;

const skillRoot = fileURLToPath(new URL("../../../.claude/skills/godomaster", import.meta.url));
const templatesUrl = new URL("../../data/templates.json", import.meta.url);
const realIndex = await buildIndex(skillRoot);

async function readTemplates(): Promise<{ schemaVersion: number; templates: CodeTemplate[] }> {
  return JSON.parse(await readFile(templatesUrl, "utf8")) as {
    schemaVersion: number;
    templates: CodeTemplate[];
  };
}

function hasCodePayload(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasCodePayload);
  return Object.entries(value).some(([key, child]) => key === "code" || key === "content" || hasCodePayload(child));
}

test("templates.json contains exactly six curated metadata-only templates", async () => {
  const catalog = await readTemplates();
  assert.equal(catalog.schemaVersion, 1);
  assert.deepEqual(catalog.templates.map((template) => template.id), [...TEMPLATE_IDS]);
  assert.equal(hasCodePayload(catalog), false);

  for (const template of catalog.templates) {
    assert.ok(template.title.length > 0);
    assert.ok(template.sourceReference.length > 0);
    assert.ok(template.sourceSection.length > 0);
    assert.ok(template.dependencies.length > 0);
    assert.ok(template.constraints.length > 0);
    assert.ok(template.acceptanceItemIds.length > 0);
    assert.equal(template.reviewStatus, "reviewed");
    assert.ok(template.minimumVersion === null || /^\d+\.\d+/.test(template.minimumVersion));
  }
});

test("all templates resolve canonical reference sections, code blocks, and acceptance items", async () => {
  const catalog = await readTemplates();
  for (const template of catalog.templates) {
    const generated = generateCode(template.id, realIndex);
    const reference = realIndex.references.find((candidate) => candidate.id === generated.source.referenceId);
    assert.ok(reference, `missing reference for ${template.id}`);
    const section = reference.sections.find((candidate) => candidate.id === generated.source.sectionId);
    assert.ok(section, `missing section for ${template.id}`);
    const block = section.codeBlocks.find(
      (candidate) => candidate.lineStart === generated.source.lineStart && candidate.contentHash === generated.source.contentHash,
    );
    assert.ok(block, `missing code block for ${template.id}`);

    assert.equal(generated.code, block.content);
    assert.equal(generated.language, block.language);
    assert.equal(generated.source.lineEnd, block.lineEnd);
    assert.equal(generated.written, false);
    assert.deepEqual(generated.constraints, template.constraints);
    assert.deepEqual(generated.dependencies, template.dependencies);
    assert.deepEqual(generated.acceptanceItemIds, template.acceptanceItemIds);
    for (const acceptanceId of generated.acceptanceItemIds) {
      assert.ok(
        reference.checklist.some((item) => item.id === acceptanceId),
        `${template.id} references unknown acceptance item ${acceptanceId}`,
      );
    }
  }
});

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

  assert.equal(generated.code, block.content);
  assert.equal(generated.source.contentHash, "runtime-hash");
  assert.match(generated.code, /runtime-index-sentinel/);
  assert.equal(generated.written, false);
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
});
