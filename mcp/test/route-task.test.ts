import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { buildIndex } from "../src/index/build-index.js";
import { routeTask } from "../src/index/route-task.js";

const skillRoot = resolve(import.meta.dirname, "../../.claude/skills/godomaster");

test("routeTask ranks canonical routes and returns acceptance-plan input", async () => {
  const index = await buildIndex(skillRoot);
  const output = routeTask(index, { task: "Save/load JSON migration", engineVersion: "4.4.1-stable" });
  assert.equal(output.candidates[0]?.route.primary, "14-godot-file-io");
  assert.equal(output.candidates[0]?.confidence, "high");
  assert.ok(output.candidates[0]?.matchedTerms.includes("save"));
  assert.equal(output.normalizedEngineVersion, "4.4.1");
  assert.deepEqual(output.suggestedPlanInput, {
    task: "Save/load JSON migration",
    primaryReference: "14-godot-file-io",
    companionReferences: ["17-godot-testing", "18-godot-architecture-tooling"],
    engineVersion: "4.4.1-stable",
  });
  assert.match(output.candidates[0]?.source ?? "", /^SKILL\.md:\d+$/);
});

test("routeTask expands Chinese aliases before scoring canonical routes", async () => {
  const index = await buildIndex(skillRoot);
  const output = routeTask(index, { task: "存档迁移" });
  assert.equal(output.candidates[0]?.route.primary, "14-godot-file-io");
  assert.ok(output.expandedTerms.includes("save"));
  assert.ok(output.expandedTerms.includes("json"));
});

test("routeTask uses deterministic fallback ordering when nothing matches", async () => {
  const index = await buildIndex(skillRoot);
  const first = routeTask(index, { task: "zzzz qqqq", limit: 3 });
  const second = routeTask(index, { task: "zzzz qqqq", limit: 3 });
  assert.deepEqual(first, second);
  assert.equal(first.candidates.length, 3);
  assert.ok(first.candidates.every((candidate) => candidate.confidence === "low"));
  assert.ok(first.warnings.some((warning) => warning.includes("No route matched")));
});
