import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { planAcceptance } from "../src/index/acceptance.js";
import { buildIndex, computeIndexHash } from "../src/index/build-index.js";
import { catalog } from "../src/index/catalog.js";
import { evaluateAcceptance } from "../src/index/evaluate-acceptance.js";
import { routeTask } from "../src/index/route-task.js";
import { searchKnowledge } from "../src/index/search.js";
import { generateCode } from "../src/tools/generate-code.js";

const skillRoot = resolve(import.meta.dirname, "../../.claude/skills/godomaster");

test("canonical lifecycle manifest covers all 33 references and eight stages", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  assert.equal(index.references.length, 33);
  assert.equal(index.lifecycle.length, 8);
  assert.equal(new Set(index.references.map((reference) => reference.lifecycleStage)).size, 8);
  for (const stage of index.lifecycle) {
    assert.equal(stage.referenceIds.length, index.references.filter((reference) => reference.lifecycleStage === stage.id).length);
  }
  for (const reference of index.references) {
    assert.ok(index.routes.some((route) => route.primary === reference.id), `${reference.id} has no route`);
    assert.ok(reference.checklist.length > 0, `${reference.id} has no checklist`);
  }
});

test("catalog and task routing support lifecycle-stage filters", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const concept = catalog(index, { lifecycleStage: "concept" });
  assert.deepEqual(concept.references.map((reference) => reference.id), ["22-game-concept-preproduction"]);
  assert.deepEqual(concept.templates.map((template) => template.id), ["concept-brief"]);
  assert.equal(concept.lifecycleStage, "concept");
  assert.equal(concept.lifecycle.length, 8);

  const implementation = catalog(index, { lifecycleStage: "implementation" });
  assert.equal(implementation.references.length, 17);
  const noLeak = catalog(index, { lifecycleStage: "concept", domain: "physics" });
  assert.equal(noLeak.references.length, 0);
  assert.equal(noLeak.routes.length, 0);
  assert.equal(noLeak.templates.length, 0);
  assert.equal(noLeak.stats.templateCount, index.templates.length);
  const routed = routeTask(index, { task: "立项受众验证", lifecycleStage: "concept" });
  assert.equal(routed.lifecycleStage, "concept");
  assert.equal(routed.candidates[0]?.route.primary, "22-game-concept-preproduction");
});

test("search accepts the complete reference set beyond the former 22-ID limit", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const referenceIds = index.references.map((reference) => reference.id);
  const output = searchKnowledge(index, { query: "game", referenceIds, limit: 20 });
  assert.ok(output.results.length > 0);
  assert.ok(output.results.every((result) => referenceIds.includes(result.referenceId)));
});

test("lifecycle acceptance plans use stage-aware defaults without engine warnings", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const concept = planAcceptance(index, { task: "Validate concept", primaryReference: "22-game-concept-preproduction" });
  assert.equal(concept.lifecycleStage, "concept");
  assert.equal(concept.validationDepth, "market_review");
  assert.equal(concept.versionWarnings.some((warning) => warning.includes("Engine version was not supplied")), false);

  const legal = planAcceptance(index, { task: "Review rights", primaryReference: "32-legal-rights-compliance" });
  assert.equal(legal.lifecycleStage, "governance");
  assert.equal(legal.validationDepth, "legal_review");

  const release = planAcceptance(index, { task: "Prepare release", primaryReference: "12-godot-export-deploy" });
  assert.equal(release.lifecycleStage, "release");
  assert.equal(release.validationDepth, "release_readiness");
  assert.ok(release.versionWarnings.some((warning) => warning.includes("Engine version was not supplied")));

  const production = planAcceptance(index, { task: "Audit accessibility", primaryReference: "27-ux-accessibility" });
  assert.equal(production.lifecycleStage, "production");
  assert.ok(production.versionWarnings.some((warning) => warning.includes("Engine version was not supplied")));
});

test("conditional acceptance items can be resolved as not_applicable with rationale", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const plan = planAcceptance(index, {
    task: "Verify save migration",
    primaryReference: "14-godot-file-io",
    companionReferences: ["17-godot-testing"],
    engineVersion: "4.4",
  });
  const evidence = plan.acceptanceItems.map((item) => item.applicability === "conditional"
    ? { itemId: item.id, status: "not_applicable" as const, notes: "Condition does not apply to this project." }
    : { itemId: item.id, status: "passed" as const, summary: "Lifecycle contract evidence." });
  const result = evaluateAcceptance(index, { plan, evidence });
  assert.equal(result.overall, "complete");
  assert.ok(result.counts.not_applicable > 0);
  assert.equal(result.unresolvedConditionalItemIds.length, 0);
});

test("acceptance-method inference does not confuse technical contracts or font support with legal/community review", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const item = (referenceId: string, text: string) => {
    const match = index.references.find((reference) => reference.id === referenceId)?.checklist.find((entry) => entry.text.includes(text));
    assert.ok(match, `${referenceId} is missing checklist text: ${text}`);
    return match;
  };
  assert.notEqual(item("20-godot-ai-behavior", "Custom BT contract").method, "legal_review");
  assert.notEqual(item("26-art-audio-narrative-production", "integration contract").method, "legal_review");
  assert.notEqual(item("19-godot-localization", "Fonts support").method, "community_review");
  assert.equal(item("32-legal-rights-compliance", "Payments, taxes, refunds").method, "legal_review");
  assert.equal(item("32-legal-rights-compliance", "complaint/takedown").method, "legal_review");
  assert.equal(item("32-legal-rights-compliance", "legal certification").method, "legal_review");
});

test("index hash changes when lifecycle metadata changes", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const base = computeIndexHash(index, index.templates, index.searchAliases);
  const changed = {
    ...index,
    lifecycle: index.lifecycle.map((stage, position) => position === 0
      ? { ...stage, exitEvidence: `${stage.exitEvidence} changed` }
      : stage),
  };
  assert.notEqual(computeIndexHash(changed, index.templates, index.searchAliases), base);
});

test("required acceptance items can be waived only with a rationale", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const plan = planAcceptance(index, {
    task: "Verify save migration",
    primaryReference: "14-godot-file-io",
    companionReferences: ["17-godot-testing"],
    engineVersion: "4.4",
  });
  const required = plan.acceptanceItems.find((item) => item.applicability === "required");
  assert.ok(required);
  const evidence = plan.acceptanceItems.map((item) => {
    if (item.id === required.id) {
      return { itemId: item.id, status: "not_applicable" as const, notes: "Not applicable to a new project with no legacy saves." };
    }
    return { itemId: item.id, status: "passed" as const, summary: "Lifecycle contract evidence." };
  });
  const waived = evaluateAcceptance(index, { plan, evidence });
  assert.ok(waived.waivedRequiredItemIds.includes(required.id));
  assert.equal(waived.unmetRequiredItemIds.length, 0);
  assert.equal(waived.overall, "complete");

  const missingRationale = evidence.map((entry) => entry.itemId === required.id
    ? { itemId: entry.itemId, status: "not_applicable" as const }
    : entry);
  const incomplete = evaluateAcceptance(index, { plan, evidence: missingRationale });
  assert.ok(incomplete.missingEvidenceItemIds.includes(required.id));
  assert.equal(incomplete.overall, "incomplete");
});

test("document templates generate Markdown with HTML source provenance", async () => {
  const index = await buildIndex(skillRoot, { requireLifecycle: true });
  const generated = generateCode("concept-brief", index);
  assert.equal(generated.kind, "document");
  assert.equal(generated.language, "markdown");
  assert.match(generated.code, /^<!-- Source: references\/22-game-concept-preproduction\.md:/);
  assert.match(generated.code, /# Concept Brief/);
  assert.equal(generated.written, false);
});
