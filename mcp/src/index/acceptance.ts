import type {
  AcceptanceMethod,
  AcceptancePlan,
  PlannedAcceptanceItem,
  ReferenceDoc,
  SkillIndex,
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
  projectRoot?: string | undefined;
}

const VALIDATION_DEPTHS = new Set<AcceptanceMethod>([
  "document_review",
  "static_check",
  "parser",
  "unit",
  "scene",
  "runtime",
  "visual",
  "export",
  "performance",
]);

function defaultDepth(risk: "low" | "medium" | "high"): AcceptanceMethod {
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
): string[] {
  const warnings: string[] = [];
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

    const minimums = new Map<string, string[]>();
    for (const reference of selected) {
      const content = reference.content.toLowerCase();
      const pattern = /\b(\d+\.\d+(?:\.\d+)?)\s*\+/g;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(content)) !== null) {
        const minimum = match[1];
        if (!minimum) continue;
        const comparison = compareGodotVersions(normalizedEngine, minimum);
        if (comparison !== null && comparison < 0) {
          const sources = minimums.get(minimum) ?? [];
          sources.push(reference.id);
          minimums.set(minimum, sources);
        }
      }
    }
    for (const [minimum, sources] of [...minimums.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      warnings.push(
        `Godot ${normalizedEngine} is below a documented ${minimum}+ requirement in ${[...new Set(sources)].join(", ")}.`,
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
  const warnings = versionWarnings(index, selected.map((item) => item.reference), input.engineVersion, normalizedEngine);
  const acceptanceItems: PlannedAcceptanceItem[] = [];
  for (const { reference } of selected) {
    for (const item of reference.checklist) {
      acceptanceItems.push({
        ...item,
        source: `${reference.path}:${item.sourceLine}`,
        applicability: item.condition ? "conditional" : "required",
        status: "pending",
      });
    }
  }

  const risk = input.risk ?? "medium";
  const validationDepth = input.validationDepth ?? defaultDepth(risk);
  if (!VALIDATION_DEPTHS.has(validationDepth)) {
    throw new Error(`Unsupported validation depth: ${String(validationDepth)}`);
  }

  limitations.push(
    "This is a plan only: no tests were run and no Godot process was invoked.",
    "Checklist methods are deterministic heuristics; review them against the project before execution.",
    "Conditional items require an applicability decision and remain pending until reviewed.",
  );
  if (input.projectRoot) {
    limitations.push(`Project root was recorded for planning only: ${input.projectRoot}.`);
  }

  return {
    task,
    references: selected.map(({ reference, role }) => ({
      id: reference.id,
      role,
      contentHash: reference.contentHash,
    })),
    versionWarnings: warnings,
    acceptanceItems,
    execution: {
      testsRun: false,
      godotInvoked: false,
      reason: `Acceptance planning only. Risk=${risk}; requested validation depth=${validationDepth}.`,
    },
    limitations,
  };
}
