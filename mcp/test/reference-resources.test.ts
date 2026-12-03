import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import test from "node:test";
import { buildIndex } from "../src/index/build-index.js";
import { readReferenceResource } from "../src/resources/register-resources.js";

const skillRoot = resolve(import.meta.dirname, "../../.claude/skills/godomaster");

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

test("full reference resource returns untruncated canonical content and hashes", async () => {
  const index = await buildIndex(skillRoot);
  const reference = index.references.find((item) => item.id === "14-godot-file-io");
  assert.ok(reference);
  const result = readReferenceResource(index, reference.id, "full");
  assert.equal(result.content, reference.content);
  assert.equal(result.truncated, false);
  assert.equal(result.lineStart, 1);
  assert.equal(result.lineEnd, reference.lineCount);
  assert.equal(result.sourceContentHash, reference.contentHash);
  assert.equal(result.contentHash, sha256(result.content));
});

test("section reference resource preserves source line range and content hash", async () => {
  const index = await buildIndex(skillRoot);
  const reference = index.references.find((item) => item.id === "14-godot-file-io");
  assert.ok(reference);
  const section = reference.sections.find((item) => item.heading === "Save/Load JSON Helpers");
  assert.ok(section);
  const result = readReferenceResource(index, reference.id, "section", section.id);
  const expected = reference.content.split(/\r?\n/).slice(section.lineStart - 1, section.lineEnd).join("\n");
  assert.equal(result.content, expected);
  assert.equal(result.sectionId, section.id);
  assert.equal(result.lineStart, section.lineStart);
  assert.equal(result.lineEnd, section.lineEnd);
  assert.equal(result.contentHash, sha256(expected));
  assert.equal(result.sourceContentHash, reference.contentHash);
});

test("reference resources reject unknown references and sections", async () => {
  const index = await buildIndex(skillRoot);
  assert.throws(() => readReferenceResource(index, "missing", "full"), /Unknown reference/);
  assert.throws(
    () => readReferenceResource(index, "14-godot-file-io", "section", "missing"),
    /Unknown section/,
  );
});
