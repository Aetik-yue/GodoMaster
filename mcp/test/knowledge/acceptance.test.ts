import assert from "node:assert/strict";
import test from "node:test";
import { planAcceptance } from "../../src/index/acceptance.js";
import { buildIndex } from "../../src/index/build-index.js";
import { createKnowledgeFixture } from "./helpers.test.js";

test("planAcceptance adds workflow, caps companions, and keeps every item pending", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const plan = planAcceptance(index, {
    task: "Collision and physics bodies",
    primaryReference: "07-godot-physics",
    companionReferences: ["17-godot-testing", "03-gdscript-pro", "00-workflow-and-versioning"],
    engineVersion: "4.3",
    risk: "high",
    validationDepth: "scene",
  });

  assert.deepEqual(
    plan.references.map((reference) => [reference.id, reference.role]),
    [
      ["00-workflow-and-versioning", "workflow"],
      ["07-godot-physics", "primary"],
      ["17-godot-testing", "companion"],
      ["03-gdscript-pro", "companion"],
    ],
  );
  assert.equal(plan.references.filter((reference) => reference.role === "companion").length, 2);
  assert.ok(plan.acceptanceItems.length > 0);
  assert.ok(plan.acceptanceItems.every((item) => item.status === "pending"));
  assert.ok(plan.acceptanceItems.some((item) => item.applicability === "conditional"));
  assert.ok(plan.acceptanceItems.some((item) => item.applicability === "required"));
  assert.ok(plan.acceptanceItems.every((item) => item.source.includes(".md:")));
  assert.ok(plan.versionWarnings.some((warning) => warning.includes("4.4+")));
  assert.equal(plan.execution.testsRun, false);
  assert.equal(plan.execution.godotInvoked, false);
  assert.match(plan.execution.reason, /validation depth=scene/);
});

test("planAcceptance uses routed companions by default and rejects unknown primaries", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const plan = planAcceptance(index, {
    task: "Collision and physics bodies",
    primaryReference: "07",
  });
  assert.deepEqual(
    plan.references.filter((reference) => reference.role === "companion").map((reference) => reference.id),
    ["03-gdscript-pro", "17-godot-testing"],
  );
  assert.throws(
    () => planAcceptance(index, { task: "Unknown", primaryReference: "missing" }),
    /Unknown reference/,
  );
});
