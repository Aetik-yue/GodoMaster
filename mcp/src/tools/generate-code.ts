import { readFileSync } from "node:fs";
import { sha256 } from "../index/markdown.js";
import { parseGodotVersion } from "../godot/version.js";
import type { CodeBlock, CodeTemplate, GeneratedCode, ReferenceDoc, ReviewedCodeTemplate, Section, SkillIndex } from "../types.js";

export type { ReviewedCodeTemplate } from "../types.js";

interface TemplateFile {
  schemaVersion: number;
  templates: ReviewedCodeTemplate[];
}

export interface ReviewedGeneratedCode extends GeneratedCode {
  reviewWarning?: string;
}

const DEFAULT_TEMPLATE_URL = new URL("../../data/templates.json", import.meta.url);
const TEMPLATE_CACHE = new Map<string, { fingerprint: string; templates: ReviewedCodeTemplate[] }>();

const TEMPLATE_KINDS = new Set<CodeTemplate["kind"]>(["gdscript", "scene", "shader", "test", "config", "document"]);
const REVIEW_STATUSES = new Set<CodeTemplate["reviewStatus"]>(["reviewed", "needs_fix", "unverified"]);

function loadTemplates(url: URL = DEFAULT_TEMPLATE_URL): ReviewedCodeTemplate[] {
  const key = url.href;
  const raw = readFileSync(url, "utf8");
  const fingerprint = sha256(raw);
  const cached = TEMPLATE_CACHE.get(key);
  if (cached?.fingerprint === fingerprint) return cached.templates;

  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") throw new Error("templates.json must contain an object.");
  const candidate = parsed as Partial<TemplateFile>;
  if (candidate.schemaVersion !== 1 || !Array.isArray(candidate.templates)) {
    throw new Error("templates.json has an unsupported or invalid schema.");
  }
  const ids = new Set<string>();
  for (const template of candidate.templates) {
    if (
      !template ||
      typeof template.id !== "string" ||
      template.id.length === 0 ||
      ids.has(template.id) ||
      typeof template.title !== "string" ||
      !TEMPLATE_KINDS.has(template.kind) ||
      typeof template.sourceReference !== "string" ||
      template.sourceReference.trim().length === 0 ||
      typeof template.sourceSection !== "string" ||
      template.sourceSection.trim().length === 0 ||
      (template.additionalSourceSections !== undefined &&
        (!Array.isArray(template.additionalSourceSections) ||
          !template.additionalSourceSections.every(
            (section) => typeof section === "string" && section.trim().length > 0,
          ))) ||
      (template.includeAllCodeBlocks !== undefined && typeof template.includeAllCodeBlocks !== "boolean") ||
      (template.minimumVersion !== null &&
        (typeof template.minimumVersion !== "string" || !parseGodotVersion(template.minimumVersion))) ||
      !Array.isArray(template.constraints) ||
      !template.constraints.every((item) => typeof item === "string") ||
      !Array.isArray(template.dependencies) ||
      !template.dependencies.every((item) => typeof item === "string") ||
      !Array.isArray(template.parameters) ||
      !template.parameters.every(
        (parameter) =>
          parameter &&
          typeof parameter.name === "string" &&
          typeof parameter.type === "string" &&
          typeof parameter.description === "string" &&
          (parameter.default === undefined || typeof parameter.default === "string"),
      ) ||
      !Array.isArray(template.acceptanceItemIds) ||
      !template.acceptanceItemIds.every((item) => typeof item === "string") ||
      !REVIEW_STATUSES.has(template.reviewStatus) ||
      typeof template.reviewer !== "string" ||
      template.reviewer.trim().length === 0 ||
      typeof template.reviewedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(template.reviewedAt) ||
      !validReviewedSourceHash(template.reviewedSourceHash)
    ) {
      throw new Error("templates.json contains an invalid or duplicate template.");
    }
    ids.add(template.id);
  }
  const templates = candidate.templates;
  TEMPLATE_CACHE.set(key, { fingerprint, templates });
  return templates;
}

function validReviewedSourceHash(value: unknown): value is string | string[] {
  if (typeof value === "string") return /^[a-f0-9]{64}$/i.test(value);
  return Array.isArray(value) && value.length > 0 && value.every(
    (hash) => typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash),
  );
}

export function listReviewedCodeTemplates(url: URL = DEFAULT_TEMPLATE_URL): ReviewedCodeTemplate[] {
  return loadTemplates(url);
}

// Catalog output has a stable public schema. Review provenance is consumed by
// generation/index hashing without changing that catalog contract.
export function listCodeTemplates(url: URL = DEFAULT_TEMPLATE_URL): CodeTemplate[] {
  return loadTemplates(url).map((template) => {
    const { reviewer: _reviewer, reviewedAt: _reviewedAt, reviewedSourceHash: _reviewedSourceHash, ...publicTemplate } = template;
    return publicTemplate;
  });
}

function normalize(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

function referenceMatches(reference: ReferenceDoc, sourceReference: string): boolean {
  const wanted = normalize(sourceReference).replace(/^#/, "");
  const path = normalize(reference.path);
  const id = normalize(reference.id);
  const basename = path.split("/").pop() ?? path;
  const stem = basename.replace(/\.md$/i, "");
  return (
    id === wanted ||
    path === wanted ||
    basename === wanted ||
    stem === wanted ||
    path.endsWith(`/${wanted}`) ||
    basename === `${wanted}.md`
  );
}

function resolveReference(index: SkillIndex, sourceReference: string): ReferenceDoc {
  const matches = index.references.filter((reference) => referenceMatches(reference, sourceReference));
  if (matches.length === 1 && matches[0]) return matches[0];
  if (matches.length === 0) {
    throw new Error(`Template source reference was not found in the index: ${sourceReference}`);
  }
  throw new Error(`Template source reference is ambiguous in the index: ${sourceReference}`);
}

function slug(value: string): string {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function sectionMatches(section: Section, sourceSection: string): boolean {
  const wanted = normalize(sourceSection).replace(/^#+\s*/, "");
  const values = [section.id, section.heading, section.headingPath.join(" > "), section.headingPath.at(-1) ?? ""];
  return values.some((value) => {
    const normalized = normalize(value);
    return normalized === wanted || slug(normalized) === slug(wanted);
  });
}

function resolveSection(reference: ReferenceDoc, sourceSection: string): Section {
  const matches = reference.sections.filter((section) => sectionMatches(section, sourceSection));
  if (matches.length === 1 && matches[0]) return matches[0];
  if (matches.length === 0) {
    throw new Error(`Template source section was not found in ${reference.id}: ${sourceSection}`);
  }
  throw new Error(`Template source section is ambiguous in ${reference.id}: ${sourceSection}`);
}

function resolveCodeBlocks(section: Section, kind: CodeTemplate["kind"], includeAll: boolean): CodeBlock[] {
  const preferredLanguages: Record<CodeTemplate["kind"], string[]> = {
    gdscript: ["gdscript", "gd"],
    scene: ["tscn", "scene", "text", "plaintext", ""],
    shader: ["gdshader", "shader"],
    test: ["gdscript", "gd"],
    config: ["godot", "ini", "cfg", "text", "plaintext", ""],
    document: ["markdown", "md", "text", "plaintext", ""],
  };
  const matches = section.codeBlocks.filter((block) =>
    preferredLanguages[kind].includes(normalize(block.language)),
  );
  if (matches.length === 0) {
    const fallback = section.codeBlocks[0];
    if (!fallback) throw new Error(`Template source section has no code block: ${section.heading}`);
    return [fallback];
  }
  return includeAll ? matches : matches.slice(0, 1);
}

function sourceCommentPrefix(kind: CodeTemplate["kind"]): string {
  if (kind === "shader") return "//";
  if (kind === "scene" || kind === "config") return ";";
  return "#";
}

function formatSourceComment(
  kind: CodeTemplate["kind"],
  reference: ReferenceDoc,
  section: Section,
  block: CodeBlock,
): string {
  const source = `Source: ${reference.path}:${block.lineStart}-${block.lineEnd} (${section.headingPath.join(" > ")})`;
  return kind === "document" ? `<!-- ${source} -->` : `${sourceCommentPrefix(kind)} ${source}`;
}

export function generateCode(templateId: string, index: SkillIndex): ReviewedGeneratedCode {
  const template = index.templates.find((candidate) => candidate.id === templateId);
  if (!template) throw new Error(`Unknown code template: ${templateId}`);

  const reference = resolveReference(index, template.sourceReference);
  const sourceSections = [template.sourceSection, ...(template.additionalSourceSections ?? [])];
  const sources = sourceSections.flatMap((sourceSection) => {
    const section = resolveSection(reference, sourceSection);
    return resolveCodeBlocks(section, template.kind, template.includeAllCodeBlocks === true).map((block) => ({
      source: {
        referenceId: reference.id,
        sectionId: section.id,
        lineStart: block.lineStart,
        lineEnd: block.lineEnd,
        contentHash: block.contentHash,
      },
      code: `${formatSourceComment(template.kind, reference, section, block)}\n${block.content}`,
      language: block.language,
    }));
  });
  const first = sources[0];
  if (!first) throw new Error(`Template has no source sections: ${templateId}`);

  const expectedHashes = Array.isArray(template.reviewedSourceHash)
    ? template.reviewedSourceHash
    : [template.reviewedSourceHash];
  const actualHashes = sources.map((entry) => entry.source.contentHash);
  const sourceMatchesReview =
    actualHashes.length === expectedHashes.length &&
    actualHashes.every((hash, position) => hash === expectedHashes[position]);
  const result: ReviewedGeneratedCode = {
    templateId: template.id,
    title: template.title,
    kind: template.kind,
    code: sources.map((entry) => entry.code).join("\n\n"),
    language: first.language,
    source: first.source,
    sources: sources.map((entry) => entry.source),
    minimumVersion: template.minimumVersion,
    constraints: [...template.constraints],
    dependencies: [...template.dependencies],
    acceptanceItemIds: [...template.acceptanceItemIds],
    reviewStatus: sourceMatchesReview ? template.reviewStatus : "needs_fix",
    written: false,
  };
  if (!sourceMatchesReview) {
    result.reviewWarning =
      `Template ${template.id} source block hash does not match reviewedSourceHash; ` +
      "reviewStatus has been downgraded to needs_fix and the template requires re-review.";
  }
  return result;
}
