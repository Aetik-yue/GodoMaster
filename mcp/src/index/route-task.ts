import { expandQueryTerms, tokenize } from "./search.js";
import { normalizeGodotVersion } from "./versions.js";
import type { RouteInfo, SkillIndex } from "../types.js";

export interface RouteTaskInput {
  task: string;
  limit?: number | undefined;
  engineVersion?: string | undefined;
  lifecycleStage?: string | undefined;
}

export interface TaskRouteCandidate {
  route: RouteInfo;
  score: number;
  confidence: "high" | "medium" | "low";
  matchedTerms: string[];
  rationale: string;
  source: string;
  primary: { id: string; title: string; path: string };
  companions: Array<{ id: string; title: string; path: string }>;
}

export interface RouteTaskOutput {
  task: string;
  lifecycleStage: string | null;
  normalizedEngineVersion: string | null;
  expandedTerms: string[];
  candidates: TaskRouteCandidate[];
  suggestedPlanInput?: {
    task: string;
    primaryReference: string;
    companionReferences: string[];
    engineVersion?: string;
  };
  warnings: string[];
}

function uniqueTerms(value: string): string[] {
  return [...new Set(tokenize(value))].filter((term) => term.length > 1);
}

function referenceSummary(index: SkillIndex, id: string) {
  const reference = index.references.find((candidate) => candidate.id === id);
  return reference
    ? { id: reference.id, title: reference.title, path: reference.path }
    : { id, title: id, path: "" };
}

export function routeTask(index: SkillIndex, input: RouteTaskInput): RouteTaskOutput {
  const task = input.task.trim();
  if (!task) throw new Error("task must not be empty.");
  const limit = Math.min(10, Math.max(1, Math.floor(input.limit ?? 5)));
  const normalizedTask = task.toLowerCase();
  const warnings: string[] = [];
  const normalizedEngineVersion = input.engineVersion ? normalizeGodotVersion(input.engineVersion) : null;
  if (input.engineVersion && !normalizedEngineVersion) {
    warnings.push(`Could not normalize engine version “${input.engineVersion}”.`);
  }
  const expansion = expandQueryTerms(task, index.searchAliases);
  const taskTerms = uniqueTerms(expansion.terms.join(" "));
  const lifecycleStage = input.lifecycleStage?.trim() || null;
  if (lifecycleStage && !index.lifecycle.some((stage) => stage.id === lifecycleStage)) {
    throw new Error(`Unknown lifecycle stage: ${lifecycleStage}`);
  }
  const allowedReferences = lifecycleStage
    ? new Set(index.references.filter((reference) => reference.lifecycleStage === lifecycleStage).map((reference) => reference.id))
    : null;

  const ranked = index.routes
    .filter((route) => !allowedReferences || allowedReferences.has(route.primary))
    .map((route) => {
      const routeTerms = uniqueTerms(route.task);
      const matchedTerms = taskTerms.filter((term) => routeTerms.includes(term));
      const phraseMatch = normalizedTask.length >= 4 && route.task.toLowerCase().includes(normalizedTask);
      const score = matchedTerms.length * 10 + (phraseMatch ? 12 : 0);
      const confidence = score >= 20 || (phraseMatch && matchedTerms.length > 0)
        ? "high"
        : score > 0
          ? "medium"
          : "low";
      const rationale = matchedTerms.length > 0
        ? `Matched task terms: ${matchedTerms.join(", ")}.`
        : phraseMatch
          ? "Matched the task phrase against the canonical route label."
          : "No direct lexical match; this is a low-confidence fallback based on canonical route order.";
      return {
        route,
        score,
        confidence,
        matchedTerms,
        rationale,
        source: `SKILL.md:${route.sourceLine}`,
        primary: referenceSummary(index, route.primary),
        companions: route.companions.map((id) => referenceSummary(index, id)),
      } satisfies TaskRouteCandidate;
    });

  ranked.sort((left, right) =>
    right.score - left.score ||
    left.route.sourceLine - right.route.sourceLine ||
    (left.route.primary < right.route.primary ? -1 : left.route.primary > right.route.primary ? 1 : 0),
  );
  const candidates = ranked.slice(0, limit);
  const top = candidates[0];
  if (!top) warnings.push("No canonical routes are available in the loaded index.");
  else if (top.confidence === "low") warnings.push("No route matched the task lexically; review the candidates before planning.");

  const output: RouteTaskOutput = {
    task,
    lifecycleStage,
    normalizedEngineVersion,
    expandedTerms: expansion.terms,
    candidates,
    warnings,
  };
  if (top) {
    output.suggestedPlanInput = {
      task,
      primaryReference: top.route.primary,
      companionReferences: top.route.companions.slice(0, 2),
      ...(input.engineVersion ? { engineVersion: input.engineVersion } : {}),
    };
  }
  return output;
}
