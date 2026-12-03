import assert from "node:assert/strict";
import test from "node:test";
import { planAcceptance } from "../../src/index/acceptance.js";
import { buildIndex } from "../../src/index/build-index.js";
import type { AcceptanceMethod } from "../../src/types.js";
import { createKnowledgeFixture } from "./helpers.test.js";

const DEPTH_ORDER: AcceptanceMethod[] = [
  "document_review",
  "static_check",
  "parser",
  "unit",
  "scene",
  "runtime",
  "visual",
  "export",
  "performance",
];

function depthRank(method: AcceptanceMethod): number {
  return DEPTH_ORDER.indexOf(method);
}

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
  assert.equal(plan.validationDepth, "scene");
  const expectedItemCount = plan.references.reduce((total, reference) => {
    const source = index.references.find((candidate) => candidate.id === reference.id);
    return total + (source?.checklist.length ?? 0);
  }, 0);
  assert.equal(plan.acceptanceItems.length, expectedItemCount);
  assert.ok(plan.acceptanceItems.every((item) => item.status === "pending"));
  assert.ok(plan.acceptanceItems.every((item) => item.requiredForValidationDepth === item.method));
  assert.deepEqual(
    plan.acceptanceItems.map((item) => item.plannedOrder),
    plan.acceptanceItems.map((_, index) => index),
  );
  assert.deepEqual(
    plan.acceptanceItems.map((item) => depthRank(item.requiredForValidationDepth)),
    [...plan.acceptanceItems]
      .map((item) => depthRank(item.requiredForValidationDepth))
      .sort((left, right) => left - right),
  );
  assert.ok(plan.acceptanceItems.some((item) => item.applicability === "conditional"));
  assert.ok(plan.acceptanceItems.some((item) => item.applicability === "required"));
  assert.ok(plan.acceptanceItems.every((item) => item.source.includes(".md:")));
  assert.equal(plan.versionWarnings.some((warning) => warning.includes("4.4+")), false);
  assert.ok(plan.versionWarnings.some((warning) => warning.includes("requires Godot 4.4")));
  assert.equal(plan.limitations.some((limitation) => limitation.includes("Project root")), false);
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

test("planAcceptance validation depth changes ordering without dropping items", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  for (const reference of index.references) {
    const methods: AcceptanceMethod[] = ["document_review", "parser", "unit"];
    reference.checklist = methods.map((method, itemIndex) => ({
      id: `${reference.id}:checklist:${itemIndex + 1}`,
      text: `${method} check`,
      sourceLine: itemIndex + 1,
      condition: null,
      method,
      automation: "candidate",
      evidenceRequired: "test evidence",
    }));
  }
  const base = {
    task: "Physics",
    primaryReference: "07-godot-physics",
    companionReferences: ["17-godot-testing"],
  };

  const shallow = planAcceptance(index, { ...base, validationDepth: "document_review" });
  const deep = planAcceptance(index, { ...base, validationDepth: "performance" });

  assert.deepEqual(
    shallow.acceptanceItems.map((item) => item.id).sort(),
    deep.acceptanceItems.map((item) => item.id).sort(),
  );
  assert.notDeepEqual(
    shallow.acceptanceItems.map((item) => item.id),
    deep.acceptanceItems.map((item) => item.id),
  );
  const shallowRequired = shallow.acceptanceItems.filter(
    (item) => depthRank(item.requiredForValidationDepth) <= depthRank("document_review"),
  );
  assert.deepEqual(shallowRequired, shallow.acceptanceItems.slice(0, shallowRequired.length));
});

test("planAcceptance defaults validation depth from risk", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  assert.equal(
    planAcceptance(index, { task: "Physics", primaryReference: "07", risk: "low" }).validationDepth,
    "parser",
  );
  assert.equal(
    planAcceptance(index, { task: "Physics", primaryReference: "07", risk: "medium" }).validationDepth,
    "unit",
  );
  assert.equal(
    planAcceptance(index, { task: "Physics", primaryReference: "07", risk: "high" }).validationDepth,
    "runtime",
  );
});
