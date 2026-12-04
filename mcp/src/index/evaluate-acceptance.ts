import { GodoMasterError } from "../errors.js";
import { planAcceptance } from "./acceptance.js";
import { sha256 } from "./markdown.js";
import type {
  AcceptanceEvaluation,
  AcceptanceEvidence,
  AcceptancePlan,
  EvaluatedAcceptanceItem,
  SkillIndex,
} from "../types.js";

export interface EvaluateAcceptanceInput {
  plan: AcceptancePlan;
  evidence: AcceptanceEvidence[];
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hasEvidence(evidence: AcceptanceEvidence): boolean {
  return Boolean(
    evidence.summary?.trim() ||
    evidence.evidence?.trim() ||
    evidence.command?.trim() ||
    evidence.notes?.trim(),
  );
}

function currentPlan(index: SkillIndex, plan: AcceptancePlan): boolean {
  const primary = plan.references.find((reference) => reference.role === "primary")?.id;
  if (!primary) return false;
  let canonical: AcceptancePlan;
  try {
    canonical = planAcceptance(index, {
      task: plan.task,
      primaryReference: primary,
      companionReferences: plan.requestedCompanionReferences ?? undefined,
      engineVersion: plan.engineVersion ?? undefined,
      risk: plan.risk,
      validationDepth: plan.validationDepth,
    });
  } catch {
    return false;
  }
  const identity = (value: AcceptancePlan) => ({
    task: value.task,
    lifecycleStage: value.lifecycleStage,
    engineVersion: value.engineVersion,
    risk: value.risk,
    validationDepth: value.validationDepth,
    references: value.references,
    requestedCompanionReferences: value.requestedCompanionReferences,
    versionWarnings: value.versionWarnings,
    acceptanceItems: value.acceptanceItems,
  });
  return canonicalJson(identity(canonical)) === canonicalJson(identity(plan));
}

export function evaluateAcceptance(
  index: SkillIndex,
  input: EvaluateAcceptanceInput,
): AcceptanceEvaluation {
  if (!input.plan || !Array.isArray(input.plan.acceptanceItems) || !Array.isArray(input.evidence)) {
    throw new GodoMasterError("A complete acceptance plan and evidence array are required.", { code: "INVALID_INPUT" });
  }
  const plan = input.plan.lifecycleStage
    ? input.plan
    : {
        ...input.plan,
        lifecycleStage: index.references.find(
          (reference) => reference.id === input.plan.references.find((item) => item.role === "primary")?.id,
        )?.lifecycleStage ?? "unassigned",
      };
  const planFingerprint = sha256(canonicalJson({
    task: plan.task,
    lifecycleStage: plan.lifecycleStage,
    engineVersion: plan.engineVersion,
    risk: plan.risk,
    validationDepth: plan.validationDepth,
    references: plan.references,
    requestedCompanionReferences: plan.requestedCompanionReferences,
    versionWarnings: plan.versionWarnings,
    acceptanceItems: plan.acceptanceItems,
    staticPrechecks: plan.staticPrechecks,
    preflight: plan.preflight,
    limitations: plan.limitations,
  }));
  const planCurrent = currentPlan(index, plan);
  const warnings: string[] = [];
  if (!planCurrent) {
    warnings.push("The plan no longer matches the loaded canonical references; replan before accepting the evidence.");
  }

  const evidenceById = new Map<string, AcceptanceEvidence>();
  const unknownEvidenceItemIds: string[] = [];
  const duplicateEvidenceItemIds: string[] = [];
  const planIds = new Set(plan.acceptanceItems.map((item) => item.id));
  for (const entry of input.evidence) {
    if (!planIds.has(entry.itemId)) {
      unknownEvidenceItemIds.push(entry.itemId);
      continue;
    }
    if (evidenceById.has(entry.itemId)) {
      duplicateEvidenceItemIds.push(entry.itemId);
      continue;
    }
    evidenceById.set(entry.itemId, entry);
  }
  if (unknownEvidenceItemIds.length > 0) warnings.push("Evidence referenced acceptance item IDs that are not present in the plan.");
  if (duplicateEvidenceItemIds.length > 0) warnings.push("Duplicate evidence item IDs were ignored after the first entry.");

  const counts = { passed: 0, failed: 0, blocked: 0, not_run: 0, not_applicable: 0, required: 0, conditional: 0, needs_review: 0 };
  const unmetRequiredItemIds: string[] = [];
  const waivedRequiredItemIds: string[] = [];
  const unresolvedConditionalItemIds: string[] = [];
  const missingEvidenceItemIds: string[] = [];
  const items: EvaluatedAcceptanceItem[] = [...plan.acceptanceItems]
    .sort((left, right) => left.plannedOrder - right.plannedOrder)
    .map((item) => {
      const evidence = evidenceById.get(item.id) ?? null;
      const evidenceStatus = evidence?.status ?? "not_run";
      const evidenceSufficient = evidenceStatus === "not_run" || (evidence !== null && hasEvidence(evidence));
      counts[evidenceStatus] += 1;
      counts[item.applicability] += 1;
      if (item.applicability === "required" && evidenceStatus !== "passed" && !(evidenceStatus === "not_applicable" && evidenceSufficient)) {
        unmetRequiredItemIds.push(item.id);
      }
      if (item.applicability === "required" && evidenceStatus === "not_applicable" && evidenceSufficient) {
        waivedRequiredItemIds.push(item.id);
        warnings.push(`Required acceptance item was waived as not_applicable: ${item.id}`);
      }
      if (evidenceStatus !== "not_run" && !evidenceSufficient) missingEvidenceItemIds.push(item.id);
      if (item.applicability === "conditional" && evidenceStatus === "not_run") {
        unresolvedConditionalItemIds.push(item.id);
        warnings.push(`Conditional acceptance item remains not_run: ${item.id}`);
      }
      return {
        ...item,
        evidenceStatus,
        evidenceSufficient,
        evidence: evidence ? { ...evidence } : null,
      };
    });

  if (missingEvidenceItemIds.length > 0) {
    warnings.push("One or more non-not_run evidence entries lack a summary, evidence reference, command, or note.");
  }
  let overall: AcceptanceEvaluation["overall"];
  if (counts.failed > 0) {
    overall = "failed";
  } else if (counts.blocked > 0) {
    overall = "blocked";
  } else if (!planCurrent || counts.needs_review > 0 || unresolvedConditionalItemIds.length > 0 || unmetRequiredItemIds.length > 0 || missingEvidenceItemIds.length > 0) {
    overall = "incomplete";
  } else {
    overall = "complete";
  }

  return {
    planFingerprint,
    planCurrent,
    overall,
    counts,
    items,
    unmetRequiredItemIds,
    waivedRequiredItemIds,
    unresolvedConditionalItemIds,
    missingEvidenceItemIds,
    unknownEvidenceItemIds,
    duplicateEvidenceItemIds,
    warnings,
    execution: {
      testsRun: false,
      godotInvoked: false,
      reason: "Acceptance evidence evaluation only; no commands or Godot processes were executed.",
    },
  };
}
