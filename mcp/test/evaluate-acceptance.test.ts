import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { planAcceptance } from "../src/index/acceptance.js";
import { buildIndex } from "../src/index/build-index.js";
import { evaluateAcceptance } from "../src/index/evaluate-acceptance.js";
import type { AcceptanceEvidence } from "../src/types.js";

const skillRoot = resolve(import.meta.dirname, "../../.claude/skills/godomaster");

async function fixture() {
  const index = await buildIndex(skillRoot);
  const plan = planAcceptance(index, {
    task: "Verify save migration",
    primaryReference: "14-godot-file-io",
    companionReferences: ["17-godot-testing"],
    engineVersion: "4.4",
    validationDepth: "unit",
  });
  return { index, plan };
}

function passedEvidence(plan: Awaited<ReturnType<typeof fixture>>["plan"]): AcceptanceEvidence[] {
  return plan.acceptanceItems.map((item) => ({ itemId: item.id, status: "passed", summary: `Verified ${item.id}` }));
}

test("acceptance evaluation completes only with sufficient evidence for required items", async () => {
  const { index, plan } = await fixture();
  const before = structuredClone(plan);
  const result = evaluateAcceptance(index, { plan, evidence: passedEvidence(plan) });
  assert.equal(result.overall, "complete");
  assert.equal(result.planCurrent, true);
  assert.equal(result.counts.required, plan.acceptanceItems.filter((item) => item.applicability === "required").length);
  assert.equal(result.unmetRequiredItemIds.length, 0);
  assert.equal(result.execution.testsRun, false);
  assert.equal(result.execution.godotInvoked, false);
  assert.deepEqual(plan, before);
});

test("acceptance evaluation distinguishes failed, blocked, incomplete, and missing evidence", async () => {
  const { index, plan } = await fixture();
  const required = plan.acceptanceItems.find((item) => item.applicability === "required");
  assert.ok(required);

  const failed = evaluateAcceptance(index, {
    plan,
    evidence: passedEvidence(plan).map((entry) => entry.itemId === required.id ? { ...entry, status: "failed" } : entry),
  });
  assert.equal(failed.overall, "failed");

  const blocked = evaluateAcceptance(index, {
    plan,
    evidence: passedEvidence(plan).map((entry) => entry.itemId === required.id ? { ...entry, status: "blocked" } : entry),
  });
  assert.equal(blocked.overall, "blocked");

  const missing = evaluateAcceptance(index, {
    plan,
    evidence: passedEvidence(plan).map((entry) => entry.itemId === required.id ? { itemId: entry.itemId, status: "passed" } : entry),
  });
  assert.equal(missing.overall, "incomplete");
  assert.ok(missing.missingEvidenceItemIds.includes(required.id));
});

test("acceptance evaluation rejects tampered plan shape and content", async () => {
  const { index, plan } = await fixture();
  const evidence = passedEvidence(plan);
  const removed = structuredClone(plan);
  removed.acceptanceItems = removed.acceptanceItems.filter((item) => item.applicability !== "required");
  assert.equal(evaluateAcceptance(index, { plan: removed, evidence }).planCurrent, false);

  const rewritten = structuredClone(plan);
  const required = rewritten.acceptanceItems.find((item) => item.applicability === "required");
  assert.ok(required);
  required.applicability = "conditional";
  required.text = "Tampered acceptance criterion";
  assert.equal(evaluateAcceptance(index, { plan: rewritten, evidence }).planCurrent, false);

  const reordered = structuredClone(plan);
  reordered.acceptanceItems.reverse();
  assert.equal(evaluateAcceptance(index, { plan: reordered, evidence }).planCurrent, false);
});

test("acceptance evaluation does not complete with unresolved conditional items", async () => {
  const { index, plan } = await fixture();
  const requiredEvidence = plan.acceptanceItems
    .filter((item) => item.applicability === "required")
    .map((item) => ({ itemId: item.id, status: "passed" as const, summary: "Required evidence." }));
  const result = evaluateAcceptance(index, { plan, evidence: requiredEvidence });
  assert.equal(result.overall, "incomplete");
  assert.ok(result.unresolvedConditionalItemIds.length > 0);
});

test("acceptance evaluation preserves route-default companion intent", async () => {
  const index = await buildIndex(skillRoot);
  const plan = planAcceptance(index, {
    task: "Verify save migration",
    primaryReference: "14-godot-file-io",
    engineVersion: "4.4",
  });
  assert.equal(plan.requestedCompanionReferences, null);
  assert.ok(plan.references.some((reference) => reference.role === "companion"));
  const result = evaluateAcceptance(index, { plan, evidence: passedEvidence(plan) });
  assert.equal(result.planCurrent, true);
  assert.equal(result.overall, "complete");
});

test("conditional failed or blocked evidence prevents completion", async () => {
  const { index, plan } = await fixture();
  const conditional = plan.acceptanceItems.find((item) => item.applicability === "conditional");
  assert.ok(conditional);
  const requiredEvidence = plan.acceptanceItems
    .filter((item) => item.applicability === "required")
    .map((item) => ({ itemId: item.id, status: "passed" as const, summary: "Required evidence." }));
  const failed = evaluateAcceptance(index, {
    plan,
    evidence: [...requiredEvidence, { itemId: conditional.id, status: "failed", summary: "Conditional failure." }],
  });
  assert.equal(failed.overall, "failed");
  const blocked = evaluateAcceptance(index, {
    plan,
    evidence: [...requiredEvidence, { itemId: conditional.id, status: "blocked", summary: "Conditional blocker." }],
  });
  assert.equal(blocked.overall, "blocked");
});

test("acceptance evaluation infers lifecycle stage for older plans", async () => {
  const { index, plan } = await fixture();
  const legacyPlan = structuredClone(plan);
  delete (legacyPlan as { lifecycleStage?: string }).lifecycleStage;
  const result = evaluateAcceptance(index, { plan: legacyPlan, evidence: passedEvidence(legacyPlan) });
  assert.equal(result.planCurrent, true);
  assert.equal(result.overall, "complete");
});

test("acceptance evaluation reports unknown, duplicate, and stale plan evidence", async () => {
  const { index, plan } = await fixture();
  const evidence = passedEvidence(plan);
  const result = evaluateAcceptance(index, {
    plan,
    evidence: [...evidence, evidence[0]!, { itemId: "unknown:item", status: "passed", summary: "x" }],
  });
  assert.deepEqual(result.duplicateEvidenceItemIds, [evidence[0]!.itemId]);
  assert.deepEqual(result.unknownEvidenceItemIds, ["unknown:item"]);

  const stalePlan = structuredClone(plan);
  stalePlan.references[0]!.contentHash = "0".repeat(64);
  const stale = evaluateAcceptance(index, { plan: stalePlan, evidence: passedEvidence(stalePlan) });
  assert.equal(stale.planCurrent, false);
  assert.equal(stale.overall, "incomplete");
  assert.ok(stale.warnings.some((warning) => warning.includes("replan")));
});
