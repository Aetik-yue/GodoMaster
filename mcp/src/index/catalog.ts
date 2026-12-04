import type { Capability, CodeTemplate, ReferenceDoc, RouteInfo, SkillIndex } from "../types.js";
import type { ReferenceSectionSummary } from "./get-reference.js";

export interface CatalogInput {
  domain?: string | undefined;
  includeSections?: boolean | undefined;
}

export interface CatalogReference {
  id: string;
  order: number;
  title: string;
  description: string;
  path: string;
  contentHash: string;
  lineCount: number;
  checklistItemCount: number;
  codeBlockCount: number;
  route: RouteInfo | null;
  sections?: ReferenceSectionSummary[];
}

export interface CatalogOutput {
  domain: string | null;
  release: {
    name: string;
    version: string;
    source: string;
    documentationRange: SkillIndex["release"]["documentationRange"];
  };
  references: CatalogReference[];
  routes: RouteInfo[];
  capabilities: Capability[];
  templates: CodeTemplate[];
  freshness: SkillIndex["freshness"] & { stale: boolean };
  stats: SkillIndex["stats"] & { templateCount: number };
  warnings: string[];
}

function codeBlockCount(reference: ReferenceDoc): number {
  return new Set(
    reference.sections.flatMap((section) => section.codeBlocks.map((block) => block.lineStart)),
  ).size;
}

function referenceMatchesDomain(reference: ReferenceDoc, domain: string): boolean {
  const haystack = [
    reference.id,
    reference.title,
    reference.description,
    reference.route?.task ?? "",
    reference.route?.companions.join(" ") ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(domain);
}

export function catalog(index: SkillIndex, input: CatalogInput = {}, stale = false): CatalogOutput {
  const domain = input.domain?.trim().toLowerCase() || null;
  const references = index.references.filter(
    (reference) => !domain || referenceMatchesDomain(reference, domain),
  );
  const visibleIds = new Set(references.map((reference) => reference.id));
  const routes = index.routes.filter(
    (route) =>
      visibleIds.has(route.primary) ||
      Boolean(domain && route.task.toLowerCase().includes(domain)),
  );
  const templates = index.templates.map((template) => {
    const { reviewer: _reviewer, reviewedAt: _reviewedAt, reviewedSourceHash: _reviewedSourceHash, ...publicTemplate } = template;
    return publicTemplate;
  });
  const warnings = [...index.warnings];
  const stats = {
    ...index.stats,
    templateCount: templates.length,
  };

  return {
    domain,
    release: {
      name: index.release.name,
      version: index.release.version,
      source: index.release.source,
      documentationRange: { ...index.release.documentationRange },
    },
    references: references.map((reference) => {
      const summary: CatalogReference = {
        id: reference.id,
        order: reference.order,
        title: reference.title,
        description: reference.description,
        path: reference.path,
        contentHash: reference.contentHash,
        lineCount: reference.lineCount,
        checklistItemCount: reference.checklist.length,
        codeBlockCount: codeBlockCount(reference),
        route: reference.route ? { ...reference.route, companions: [...reference.route.companions] } : null,
      };
      if (input.includeSections) {
        summary.sections = reference.sections.map((section) => ({
          id: section.id,
          heading: section.heading,
          headingPath: [...section.headingPath],
          level: section.level,
          lineStart: section.lineStart,
          lineEnd: section.lineEnd,
          excerpt: section.excerpt,
          codeBlockCount: section.codeBlocks.length,
        }));
      }
      return summary;
    }),
    routes: routes.map((route) => ({ ...route, companions: [...route.companions] })),
    capabilities: index.capabilities.map((capability) => ({ ...capability })),
    templates: templates.map((template) => ({
      ...template,
      constraints: [...template.constraints],
      dependencies: [...template.dependencies],
      parameters: template.parameters.map((parameter) => ({ ...parameter })),
      acceptanceItemIds: [...template.acceptanceItemIds],
    })),
    freshness: { ...index.freshness, stale },
    stats,
    warnings,
  };
}
