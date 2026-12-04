import type {
  AcceptanceMethod,
  AcceptancePlan,
  PlannedAcceptanceItem,
  ReferenceDoc,
  SkillIndex,
  StaticFinding,
} from "../types.js";
import { findReference } from "./get-reference.js";
import { compareGodotVersions, normalizeGodotVersion } from "./versions.js";

export interface PlanAcceptanceInput {
  task: string;
  primaryReference: string;
  companionReferences?: string[] | undefined;
  engineVersion?: string | undefined;
  risk?: "low" | "medium" | "high" | undefined;
  validationDepth?: AcceptanceMethod | undefined;
  staticPrechecks?: StaticFinding[] | undefined;
  preflight?: AcceptancePlan["preflight"] | undefined;
}

const VALIDATION_DEPTHS: AcceptanceMethod[] = [
  "document_review",
  "design_review",
  "market_review",
  "production_review",
  "legal_review",
  "community_review",
  "analytics_review",
  "static_check",
  "parser",
  "unit",
  "scene",
  "runtime",
  "visual",
  "export",
  "release_readiness",
  "performance",
];

function validationDepthRank(method: AcceptanceMethod): number {
  return VALIDATION_DEPTHS.indexOf(method);
}

function defaultDepth(stage: string, risk: "low" | "medium" | "high"): AcceptanceMethod {
  if (stage === "concept") return "market_review";
  if (stage === "design") return "design_review";
  if (stage === "production") return "production_review";
  if (stage === "release") return "release_readiness";
  if (stage === "live") return "analytics_review";
  if (stage === "governance") return "legal_review";
  if (risk === "low") return "parser";
  if (risk === "high") return "runtime";
  return "unit";
}

function selectRoute(index: SkillIndex, primary: ReferenceDoc, task: string) {
  const routes = index.routes.filter((route) => route.primary === primary.id);
  if (routes.length <= 1) return routes[0];
  const taskTerms = new Set(
    task
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length > 1),
  );
  return [...routes].sort((left, right) => {
    const score = (route: typeof left) =>
      route.task
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((term) => taskTerms.has(term)).length;
    return score(right) - score(left) || left.sourceLine - right.sourceLine;
  })[0];
}

function versionWarnings(
  index: SkillIndex,
  selected: ReferenceDoc[],
  engineVersion: string | undefined,
  normalizedEngine: string | null,
  lifecycleStage: string,
): string[] {
  const warnings: string[] = [];
  if (!["foundation", "implementation", "production", "release"].includes(lifecycleStage)) return warnings;
  if (!engineVersion) {
    warnings.push("Engine version was not supplied; version-sensitive items remain pending.");
  } else if (!normalizedEngine) {
    warnings.push(`Could not normalize engine version “${engineVersion}”.`);
  } else {
    const range = index.release.documentationRange;
    const lower = compareGodotVersions(normalizedEngine, range.min);
    const upper = compareGodotVersions(normalizedEngine, range.max);
    if (lower !== null && upper !== null && (lower < 0 || upper > 0)) {
      warnings.push(
        `Godot ${normalizedEngine} is outside the documented ${range.min}–${range.max} range.`,
      );
    }

    for (const capability of index.capabilities) {
      if (!capability.minimumVersion) continue;
      const comparison = compareGodotVersions(normalizedEngine, capability.minimumVersion);
      if (comparison === null || comparison >= 0) continue;
      const usedBy = selected.filter((reference) =>
        reference.content.toLowerCase().includes(capability.label.toLowerCase()),
      );
      if (usedBy.length > 0) {
        warnings.push(
          `${capability.label} requires Godot ${capability.minimumVersion}; fallback: ${capability.fallback}`,
        );
      }
    }
  }
  return warnings;
}

export function planAcceptance(
  index: SkillIndex,
  input: PlanAcceptanceInput,
): AcceptancePlan {
  const task = input.task.trim();
  if (!task) throw new Error("task must not be empty.");
  const primary = findReference(index, input.primaryReference);
  const lifecycleStage = primary.lifecycleStage;
  const workflow = index.references.find((reference) => reference.order === 0) ?? null;
  const limitations: string[] = [];
  const selected: Array<{ reference: ReferenceDoc; role: "workflow" | "primary" | "companion" }> = [];

  if (workflow) selected.push({ reference: workflow, role: "workflow" });
  else limitations.push("Reference 00 is missing, so the workflow contract could not be added automatically.");
  if (primary.id !== workflow?.id) selected.push({ reference: primary, role: "primary" });

  const route = selectRoute(index, primary, task);
  const requestedCompanions = input.companionReferences ?? route?.companions ?? [];
  if (input.companionReferences && input.companionReferences.length > 2) {
    limitations.push("Only the first two requested companion references were included.");
  }
  let companionCount = 0;
  for (const companionId of requestedCompanions) {
    if (companionCount >= 2) break;
    let companion: ReferenceDoc;
    try {
      companion = findReference(index, companionId);
    } catch {
      limitations.push(`Unknown companion reference was skipped: ${companionId}.`);
      continue;
    }
    if (selected.some((item) => item.reference.id === companion.id)) continue;
    selected.push({ reference: companion, role: "companion" });
    companionCount += 1;
  }

  const normalizedEngine = input.engineVersion ? normalizeGodotVersion(input.engineVersion) : null;
  const warnings = versionWarnings(index, selected.map((item) => item.reference), input.engineVersion, normalizedEngine, lifecycleStage);
  const acceptanceItems: PlannedAcceptanceItem[] = [];
  for (const { reference } of selected) {
    for (const item of reference.checklist) {
      acceptanceItems.push({
        ...item,
        source: `${reference.path}:${item.sourceLine}`,
        applicability: item.condition ? "conditional" : "required",
        status: "pending",
        requiredForValidationDepth: item.method,
        plannedOrder: 0,
      });
    }
  }

  const risk = input.risk ?? "medium";
  const validationDepth = input.validationDepth ?? defaultDepth(lifecycleStage, risk);
  if (!VALIDATION_DEPTHS.includes(validationDepth)) {
    throw new Error(`Unsupported validation depth: ${String(validationDepth)}`);
  }
  const selectedDepthRank = validationDepthRank(validationDepth);
  acceptanceItems.sort((left, right) => {
    const leftRequired = validationDepthRank(left.requiredForValidationDepth) <= selectedDepthRank ? 0 : 1;
    const rightRequired = validationDepthRank(right.requiredForValidationDepth) <= selectedDepthRank ? 0 : 1;
    if (leftRequired !== rightRequired) return leftRequired - rightRequired;
    if (leftRequired === 0) {
      const depthDifference =
        validationDepthRank(left.requiredForValidationDepth) -
        validationDepthRank(right.requiredForValidationDepth);
      if (depthDifference !== 0) return depthDifference;
    }
    return left.source.localeCompare(right.source) || left.id.localeCompare(right.id);
  });
  acceptanceItems.forEach((item, index) => {
    item.plannedOrder = index;
  });

  limitations.push(
    "This is a plan only: no tests were run and no Godot process was invoked.",
    "Checklist methods are deterministic heuristics; review them against the project before execution.",
    "Conditional items require an applicability decision and remain pending until reviewed.",
  );

  return {
    task,
    lifecycleStage,
    engineVersion: input.engineVersion ?? null,
    risk,
    validationDepth,
    references: selected.map(({ reference, role }) => ({
      id: reference.id,
      role,
      contentHash: reference.contentHash,
    })),
    requestedCompanionReferences: input.companionReferences ? [...input.companionReferences] : null,
    versionWarnings: warnings,
    acceptanceItems,
    ...(input.staticPrechecks ? { staticPrechecks: input.staticPrechecks.map((finding) => ({ ...finding })) } : {}),
    ...(input.preflight ? { preflight: { ...input.preflight, summary: { ...input.preflight.summary }, coverage: { ...input.preflight.coverage }, limitations: [...input.preflight.limitations] } } : {}),
    execution: {
      testsRun: false,
      godotInvoked: false,
      reason: `Acceptance planning only. Risk=${risk}; requested validation depth=${validationDepth}.`,
    },
    limitations,
  };
}
