import assert from "node:assert/strict";
import test from "node:test";
import { buildIndex } from "../../src/index/build-index.js";
import { catalog } from "../../src/tools/catalog.js";
import { getReference } from "../../src/tools/get-reference.js";
import { getVersionInfo } from "../../src/tools/get-version-info.js";
import { planAcceptance } from "../../src/tools/plan-acceptance.js";
import { searchKnowledge } from "../../src/tools/search-knowledge.js";
import { createKnowledgeFixture } from "./helpers.test.js";

test("catalog filters domains and optionally includes section metadata", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const all = catalog(index);
  assert.equal(all.references.length, 4);
  assert.equal(all.references[0]?.sections, undefined);
  assert.ok(Array.isArray(all.capabilities));
  assert.ok(all.templates.length >= 6);
  assert.equal(all.stats.templateCount, all.templates.length);
  const physics = catalog(index, { domain: "physics", includeSections: true });
  assert.equal(physics.domain, "physics");
  assert.deepEqual(physics.references.map((reference) => reference.id), ["07-godot-physics"]);
  assert.ok((physics.references[0]?.sections?.length ?? 0) > 0);
  assert.equal(physics.routes.length, 1);
});

test("getReference supports overview, section, checklist, full, related, and truncation", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  const physics = index.references.find((reference) => reference.order === 7);
  assert.ok(physics);

  const overview = getReference(index, { referenceId: "07", includeRelated: true });
  assert.equal(overview.part, "overview");
  assert.match(overview.content, /## Sections/);
  assert.equal(overview.related.length, 2);

  const section = getReference(index, {
    referenceId: physics.id,
    sectionId: "collision-layers",
    part: "section",
  });
  assert.equal(section.part, "section");
  assert.match(section.content, /move_and_slide/);
  assert.equal(section.lineStart, 13);
  assert.equal(section.truncated, false);

  const inferredSection = getReference(index, {
    referenceId: physics.id,
    sectionId: "collision-layers",
  });
  assert.equal(inferredSection.part, "section");

  const checklist = getReference(index, { referenceId: physics.id, part: "checklist" });
  assert.equal(checklist.checklist.length, 4);
  assert.match(checklist.content, /Collision layers and masks/);

  const full = getReference(index, { referenceId: physics.id, part: "full" });
  assert.equal(full.content, physics.content);

  const truncated = getReference(index, { referenceId: physics.id, part: "full", maxChars: 40 });
  assert.equal(truncated.truncated, true);
  assert.ok(truncated.content.length <= 40);
  assert.throws(
    () => getReference(index, { referenceId: physics.id, part: "section" }),
    /sectionId is required/,
  );
});

test("five tool entry points expose the synchronous server contract", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  assert.equal(typeof catalog, "function");
  assert.equal(typeof searchKnowledge, "function");
  assert.equal(typeof getReference, "function");
  assert.equal(typeof getVersionInfo, "function");
  assert.equal(typeof planAcceptance, "function");
  assert.equal(searchKnowledge(index, { query: "physics" }).searchMode, "lexical_with_aliases");
  assert.equal(getVersionInfo(index).release.version, "2.1.0");
  assert.equal(planAcceptance(index, { task: "Physics", primaryReference: "07" }).task, "Physics");
});
