import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { buildIndex } from "../../src/index/build-index.js";
import { createKnowledgeFixture } from "./helpers.test.js";

test("buildIndex parses routes, fence-safe sections, evidence, and checklists", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);

  const index = await buildIndex(fixture.root);
  assert.equal(index.stats.referenceCount, 4);
  assert.equal(index.lifecycle.length, 1);
  assert.ok(index.references.every((reference) => reference.lifecycleStage === "foundation"));
  assert.equal(index.references[0]?.id, "00-workflow-and-versioning");
  assert.equal(index.release.version, "2.1.0");
  assert.deepEqual(index.release.documentationRange, {
    min: "4.3",
    max: "4.6",
    source: "references/00-workflow-and-versioning.md:10",
  });

  const physics = index.references.find((reference) => reference.order === 7);
  assert.ok(physics);
  assert.equal(physics.title, "Godot Physics");
  assert.equal(physics.route?.primary, physics.id);
  assert.deepEqual(physics.route?.companions, ["03-gdscript-pro", "17-godot-testing"]);
  assert.deepEqual(physics.related, ["00-workflow-and-versioning", "03-gdscript-pro"]);

  const collision = physics.sections.find((section) => section.heading === "Collision Layers");
  assert.ok(collision);
  assert.deepEqual(collision.headingPath, ["Godot Physics", "Collision Layers"]);
  assert.equal(collision.codeBlocks.length, 1);
  const block = collision.codeBlocks[0];
  assert.ok(block);
  assert.equal(block.language, "gdscript");
  assert.equal(block.contentHash, createHash("sha256").update(block.content).digest("hex"));
  assert.ok(block.lineStart < block.lineEnd);

  const workflow = index.references[0];
  assert.ok(workflow);
  assert.equal(
    workflow.sections.some((section) => section.heading === "Fake Heading In Fence"),
    false,
  );
  assert.equal(workflow.checklist.length, 4);
  const conditional = workflow.checklist.find((item) => item.text.includes("fallback"));
  assert.ok(conditional);
  assert.equal(conditional.condition, "if needed");
  assert.ok(conditional.sourceLine > 0);
  assert.equal(conditional.automation, "candidate");

  assert.equal(index.capabilities.length, 3);
  assert.equal(index.capabilities[0]?.minimumVersion, "4.4");
  assert.equal(index.capabilities[2]?.minimumVersion, null);
  assert.equal(index.release.validationEvidence.length, 1);
  assert.equal(index.release.validationEvidence[0]?.engineVersion, "4.7.2");
  assert.equal(index.release.validationEvidence[0]?.status, "reported");
  assert.ok(index.release.limitations[0]?.includes("not independently exercised"));
  assert.equal(index.stats.codeBlockCount, 3);
  assert.equal(index.stats.checklistItemCount, 13);

  const physicsBytes = await readFile(join(fixture.root, "references", "07-godot-physics.md"));
  assert.equal(physics.contentHash, createHash("sha256").update(physicsBytes).digest("hex"));
  assert.match(index.stats.indexHash, /^[a-f0-9]{64}$/);

  const rebuilt = await buildIndex(fixture.root);
  assert.equal(rebuilt.stats.indexHash, index.stats.indexHash);
});
