import assert from "node:assert/strict";
import test from "node:test";
import { searchKnowledge } from "../../src/index/search.js";
import { buildIndex } from "../../src/index/build-index.js";
import { createKnowledgeFixture } from "./helpers.test.js";

test("searchKnowledge expands Chinese aliases and returns deterministic lexical results", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const chinese = searchKnowledge(index, { query: "物理" });
  assert.ok(chinese.total > 0);
  assert.ok(chinese.expandedTerms.includes("physics"));
  assert.ok(chinese.results.some((result) => result.referenceId === "07-godot-physics"));
  assert.equal(chinese.searchMode, "lexical_with_aliases");
  assert.deepEqual(searchKnowledge(index, { query: "物理" }), chinese);

  const route = searchKnowledge(index, { query: "物理", contentTypes: ["route"] }).results.find(
    (result) => result.referenceId === "07-godot-physics",
  );
  assert.equal(route?.sourcePath, "SKILL.md");
  assert.ok((route?.lineStart ?? 0) > 0);

  const collision = searchKnowledge(index, { query: "碰撞" });
  assert.ok(collision.expandedTerms.includes("collision"));
  assert.ok(collision.results.every((result) => result.matchedTerms.length > 0));
});

test("searchKnowledge paginates, filters, and separates code matches", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const first = searchKnowledge(index, { query: "godot", limit: 2, offset: 0 });
  const second = searchKnowledge(index, { query: "godot", limit: 2, offset: 2 });
  assert.equal(first.total, second.total);
  assert.equal(first.results.length, 2);
  assert.equal(first.nextOffset, 2);
  assert.equal(
    first.results.some((left) =>
      second.results.some(
        (right) =>
          left.referenceId === right.referenceId &&
          left.lineStart === right.lineStart &&
          left.contentType === right.contentType,
      ),
    ),
    false,
  );

  const code = searchKnowledge(index, {
    query: "move_and_slide",
    contentTypes: ["code"],
    referenceIds: ["07-godot-physics"],
  });
  assert.equal(code.total, 1);
  assert.equal(code.results[0]?.contentType, "code");
  assert.equal(code.results[0]?.referenceId, "07-godot-physics");

  const headings = searchKnowledge(index, { query: "collision", contentTypes: ["heading"] });
  assert.ok(headings.results.every((result) => result.contentType === "heading"));
  assert.equal(searchKnowledge(index, { query: "   " }).total, 0);
});
