import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, resolve } from "node:path";
import { readTextFile } from "../lib/safe-fs.js";
import { listReviewedCodeTemplates } from "../tools/generate-code.js";
import { loadSearchAliases } from "./search.js";
import type {
  AcceptanceItem,
  AcceptanceMethod,
  Capability,
  CodeBlock,
  LifecycleStage,
  ReferenceDoc,
  ReleaseInfo,
  RouteInfo,
  Section,
  SkillIndex,
  ValidationEvidence,
} from "../types.js";
import {
  compactProse,
  normalizeReferencePath,
  parseFrontmatter,
  referenceIdFromPath,
  scanMarkdown,
  sha256,
  slugify,
  splitMarkdownLines,
  uniqueSlug,
} from "./markdown.js";
import { normalizeGodotVersion, parseDocumentationRange } from "./versions.js";
import { fingerprintSkillSources } from "./source-fingerprint.js";
import { GodoMasterError } from "../errors.js";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

interface SourceText {
  content: string;
  sha256: string;
}

interface ReleaseSource extends SourceText {
  label: string;
}

export interface BuildIndexOptions {
  templateUrl?: URL;
  aliasesUrl?: URL;
  requireLifecycle?: boolean;
}

export const INDEX_HASH_COVERAGE =
  "release, lifecycle, references, routes, capabilities, templates, and search aliases";

interface RawRouteRow {
  task: string;
  primary: string;
  companions: string[];
  sourceLine: number;
}

interface SkillMetadata {
  name: string;
  displayName: string;
  description: string;
  version: string;
}

async function readSource(skillRoot: string, relativePath: string): Promise<SourceText> {
  const file = await readTextFile(skillRoot, normalizeReferencePath(relativePath), MAX_FILE_BYTES);
  return { content: file.content, sha256: file.sha256 };
}

async function readOptional(
  skillRoot: string,
  relativePath: string,
): Promise<SourceText | null> {
  try {
    return await readSource(skillRoot, relativePath);
  } catch {
    return null;
  }
}

async function parseLifecycle(
  skillRoot: string,
  references: ReferenceDoc[],
  warnings: string[],
  required: boolean,
): Promise<LifecycleStage[]> {
  let source: SourceText | null;
  try {
    source = await readSource(skillRoot, "lifecycle.json");
  } catch (error) {
    if (required) {
      throw new GodoMasterError(`Required lifecycle manifest could not be loaded: ${error instanceof Error ? error.message : String(error)}`, {
        code: "INTERNAL_ERROR",
        cause: error,
      });
    }
    warnings.push("lifecycle.json is missing; lifecycle metadata is unavailable for this fixture.");
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(source.content);
  } catch (error) {
    throw new GodoMasterError("lifecycle.json contains invalid JSON.", { code: "INTERNAL_ERROR", cause: error });
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new GodoMasterError("lifecycle.json must contain an object.", { code: "INTERNAL_ERROR" });
  }
  const candidate = parsed as { schemaVersion?: unknown; stages?: unknown };
  if (candidate.schemaVersion !== 1 || !Array.isArray(candidate.stages) || candidate.stages.length === 0) {
    throw new GodoMasterError("lifecycle.json has an unsupported or invalid schema.", { code: "INTERNAL_ERROR" });
  }

  const stages: LifecycleStage[] = [];
  const ids = new Set<string>();
  const orders = new Set<number>();
  const assigned = new Map<string, string>();
  for (const entry of candidate.stages) {
    if (
      typeof entry !== "object" || entry === null ||
      typeof entry.id !== "string" || !entry.id.trim() || ids.has(entry.id) ||
      typeof entry.order !== "number" || !Number.isInteger(entry.order) || orders.has(entry.order) ||
      typeof entry.name !== "object" || entry.name === null || typeof entry.name.en !== "string" || typeof entry.name.zh !== "string" ||
      typeof entry.description !== "object" || entry.description === null || typeof entry.description.en !== "string" || typeof entry.description.zh !== "string" ||
      typeof entry.entryEvidence !== "string" || typeof entry.exitEvidence !== "string" ||
      !Array.isArray(entry.referenceIds) || !entry.referenceIds.every((id: unknown) => typeof id === "string" && id.length > 0)
    ) {
      throw new GodoMasterError("lifecycle.json contains an invalid stage.", { code: "INTERNAL_ERROR" });
    }
    ids.add(entry.id);
    orders.add(entry.order);
    for (const referenceId of entry.referenceIds as string[]) {
      if (assigned.has(referenceId)) {
        throw new GodoMasterError(`lifecycle.json assigns ${referenceId} to more than one stage.`, { code: "INTERNAL_ERROR" });
      }
      assigned.set(referenceId, entry.id);
    }
    stages.push({
      id: entry.id,
      order: entry.order,
      name: { en: entry.name.en, zh: entry.name.zh },
      description: { en: entry.description.en, zh: entry.description.zh },
      entryEvidence: entry.entryEvidence,
      exitEvidence: entry.exitEvidence,
      referenceIds: [...entry.referenceIds as string[]],
    });
  }

  const referenceIds = new Set(references.map((reference) => reference.id));
  for (const referenceId of assigned.keys()) {
    if (!referenceIds.has(referenceId)) {
      throw new GodoMasterError(`lifecycle.json names unknown reference ${referenceId}.`, { code: "INTERNAL_ERROR" });
    }
  }
  for (const reference of references) {
    const stage = assigned.get(reference.id);
    if (!stage) {
      throw new GodoMasterError(`lifecycle.json does not assign reference ${reference.id}.`, { code: "INTERNAL_ERROR" });
    }
    reference.lifecycleStage = stage;
  }
  return stages.sort((left, right) => left.order - right.order);
}

function isUserHome(path: string): boolean {
  const left = resolve(path);
  const right = resolve(homedir());
  return process.platform === "win32"
    ? left.toLowerCase() === right.toLowerCase()
    : left === right;
}

function canonicalRepositoryRoot(skillRoot: string): string | null {
  const skillsDirectory = resolve(skillRoot, "..");
  const claudeDirectory = resolve(skillsDirectory, "..");
  if (basename(skillsDirectory) === "skills" && basename(claudeDirectory) === ".claude") {
    const candidate = resolve(claudeDirectory, "..");
    return isUserHome(candidate) ? null : candidate;
  }
  return null;
}

async function findReleaseSource(
  skillRoot: string,
  filename: string,
): Promise<ReleaseSource | null> {
  const repositoryRoot = isUserHome(skillRoot) ? null : canonicalRepositoryRoot(skillRoot);
  const candidates: Array<{ root: string; path: string }> = isUserHome(skillRoot)
    ? []
    : [{ root: skillRoot, path: filename }];
  if (repositoryRoot && repositoryRoot !== skillRoot) {
    candidates.push({ root: repositoryRoot, path: filename });
  }
  if (filename === "skill.json") {
    // Plugin metadata is accepted only at an explicit plugin root, never by
    // walking arbitrary ancestors (which could accidentally read user files).
    if (repositoryRoot) {
      candidates.push({ root: repositoryRoot, path: ".claude-plugin/plugin.json" });
    }
    if (!isUserHome(skillRoot)) {
      candidates.push({ root: skillRoot, path: ".claude-plugin/plugin.json" });
    }
  }
  for (const candidate of candidates) {
    const source = await readOptional(candidate.root, candidate.path);
    if (source) return { ...source, label: basename(candidate.path) };
  }
  return null;
}

function parseSkillMetadata(content: string): SkillMetadata {
  const lines = splitMarkdownLines(content);
  const frontmatter = parseFrontmatter(lines);
  return {
    name: frontmatter.values.name ?? "godomaster",
    displayName: frontmatter.values.name ?? "GodoMaster",
    description: frontmatter.values.description ?? "",
    version: "",
  };
}

function firstHeadingTitle(lines: string[], fallback: string): string {
  const scan = scanMarkdown(lines);
  return scan.headings.find((heading) => heading.level === 1)?.text ?? fallback;
}

function documentDescription(
  lines: string[],
  frontmatterDescription: string,
  titleLine: number | undefined,
): string {
  if (frontmatterDescription) return frontmatterDescription;
  const scan = scanMarkdown(lines);
  const start = titleLine ?? 1;
  const end = scan.headings.find(
    (heading) => heading.level === 2 && heading.line > start,
  )?.line ?? lines.length + 1;
  const prose = lines
    .slice(start, end - 1)
    .filter((_, index) => !scan.fencedLines.has(start + index + 1))
    .join(" ");
  return compactProse([prose], 320);
}

function buildSections(lines: string[], codeBlocks: CodeBlock[]): Section[] {
  const scan = scanMarkdown(lines);
  const usedIds = new Set<string>();
  const stack: Array<{ level: number; text: string }> = [];
  const sections: Section[] = [];

  scan.headings.forEach((heading, headingIndex) => {
    while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= heading.level) {
      stack.pop();
    }
    const headingPath = [...stack.map((item) => item.text), heading.text];
    const nextBoundary = scan.headings
      .slice(headingIndex + 1)
      .find((candidate) => candidate.level <= heading.level);
    const lineEnd = nextBoundary ? nextBoundary.line - 1 : lines.length;
    const id = uniqueSlug(slugify(heading.text), usedIds);
    const excerptLines = lines
      .slice(heading.line, lineEnd)
      .filter((_, index) => !scan.fencedLines.has(heading.line + index + 1));
    sections.push({
      id,
      heading: heading.text,
      headingPath,
      level: heading.level,
      lineStart: heading.line,
      lineEnd,
      excerpt: compactProse(excerptLines),
      codeBlocks: codeBlocks.filter(
        (block) => block.lineStart > heading.line && block.lineStart <= lineEnd,
      ),
    });
    stack.push({ level: heading.level, text: heading.text });
  });

  return sections;
}

function extractCondition(text: string): { text: string; condition: string | null } {
  let cleaned = text.trim();
  let condition: string | null = null;

  const trailingParenthetical = /\(([^()]*(?:\bif\b|\bwhen\b|optional|targeting|applicable|\d+\.\d+\+)[^()]*)\)\s*[.!]?$/i.exec(
    cleaned,
  );
  if (trailingParenthetical?.[1]) {
    condition = trailingParenthetical[1].trim();
    cleaned = cleaned.slice(0, trailingParenthetical.index).trim();
  }

  if (!condition) {
    const inlineCondition = /\s+(if|when|only if|where applicable)\b.+$/i.exec(cleaned);
    if (inlineCondition) {
      condition = cleaned.slice(inlineCondition.index).trim();
      cleaned = cleaned.slice(0, inlineCondition.index).trim();
    }
  }

  if (!condition) {
    const platformCondition = /\s+(for|on)\s+(mobile|android|ios|web|desktop|console)\b[^.!]*$/i.exec(
      cleaned,
    );
    if (platformCondition) {
      condition = cleaned.slice(platformCondition.index).trim();
      cleaned = cleaned.slice(0, platformCondition.index).trim();
    }
  }

  if (!condition && /^optional\b[:\s]/i.test(cleaned)) {
    condition = "Optional";
    cleaned = cleaned.replace(/^optional\b[:\s]*/i, "").trim();
  }

  return {
    text: cleaned.replace(/[.;]\s*$/, "").trim(),
    condition,
  };
}

function inferAcceptanceMethod(text: string): AcceptanceMethod {
  const value = text.toLowerCase();
  if (/\b(legal|rights|license|licence|privacy|rating|tax|taxes|refund|refunds|subscription|subscriptions|takedown|compliance|ip clearance|copyright|trademark|payment|payments)\b/.test(value)) {
    return "legal_review";
  }
  if (/\b(analytics|telemetry|funnel|retention|live ops?|incident|monetization|iap|revenue|economy health)\b/.test(value)) {
    return "analytics_review";
  }
  if (/\b(community support|support team|customer support|moderation|community|creator|press|outreach)\b/.test(value)) {
    return "community_review";
  }
  if (/\b(market|audience|concept|positioning|wishlist|marketing|competitor|launch campaign)\b/.test(value)) {
    return "market_review";
  }
  if (/\b(core loop|game design|gdd|balance|progression|difficulty|reward|design review)\b/.test(value)) {
    return "design_review";
  }
  if (/\b(production|milestone|scope|backlog|estimate|capacity|risk register|change control|postmortem)\b/.test(value)) {
    return "production_review";
  }
  if (/\b(release readiness|go\/no-go|release candidate|launch runbook|rollback rehearsal)\b/.test(value)) {
    return "release_readiness";
  }
  if (/\b(fps|frame time|draw calls?|performance|profiler|memory usage|regression metric)\b/.test(value)) {
    return "performance";
  }
  if (/\b(export|aab|apk|pck|notariz|desktop file|release build)\b/.test(value)) {
    return "export";
  }
  if (/\b(visual|screenshot|playtest|game feel|looks|rendered on screen)\b/.test(value)) {
    return "visual";
  }
  if (/\b(unit|integration test|regression test|test coverage|parameterized test)\b/.test(value)) {
    return "unit";
  }
  if (/\b(parser|compile|syntax|gdscript|shader compile)\b/.test(value)) {
    return "parser";
  }
  if (/\b(scene|node|physics|navigation|input|ui|animation|collision|raycast|transform|lifecycle)\b/.test(value)) {
    return "scene";
  }
  if (/\b(runtime|runtime behavior|multiplayer|rpc|signal|autoload|gameplay|multiplayer)\b/.test(value)) {
    return "runtime";
  }
  if (/\b(document|documented|read|understand|convention|named|distinguishable)\b/.test(value)) {
    return "document_review";
  }
  return "static_check";
}

function evidenceForMethod(method: AcceptanceMethod): string {
  switch (method) {
    case "document_review":
      return "Reviewed source or documentation with a file/line citation.";
    case "design_review":
      return "Design review record with playtest or simulation evidence and an approval decision.";
    case "market_review":
      return "Audience, competitor, positioning, or concept evidence with assumptions and review date.";
    case "production_review":
      return "Versioned plan, backlog, risk register, or scope decision with owner and review date.";
    case "legal_review":
      return "Rights, privacy, contract, rating, or policy review by the responsible qualified reviewer.";
    case "community_review":
      return "Community, moderation, support, or creator plan with owner and escalation path.";
    case "analytics_review":
      return "Telemetry, funnel, incident, monetization, or live-ops evidence with owner and observation window.";
    case "release_readiness":
      return "Release-candidate checklist, go/no-go record, rollback rehearsal, and launch-day ownership.";
    case "static_check":
      return "Static inspection or command output showing the expected project state.";
    case "parser":
      return "Parser/compile command output for the affected script or shader.";
    case "unit":
      return "Passing unit or integration test output covering the acceptance item.";
    case "scene":
      return "Scene inspection or headless scene-test output for the affected nodes.";
    case "runtime":
      return "Runtime log or test output demonstrating the expected behavior.";
    case "visual":
      return "Screenshot or recorded manual visual inspection on the target renderer.";
    case "export":
      return "Export log plus target-platform launch or smoke-test result.";
    case "performance":
      return "Measured metric under a documented scene, device, resolution, and baseline.";
  }
}

function parseChecklist(
  lines: string[],
  section: Section | undefined,
  referenceId: string,
): AcceptanceItem[] {
  if (!section) return [];
  const scan = scanMarkdown(lines);
  const items: AcceptanceItem[] = [];
  for (let lineNumber = section.lineStart + 1; lineNumber <= section.lineEnd; lineNumber += 1) {
    if (scan.fencedLines.has(lineNumber)) continue;
    const line = lines[lineNumber - 1] ?? "";
    const match = /^\s*[-*+]\s+\[[ xX]\]\s+(.+?)\s*$/.exec(line);
    if (!match?.[1]) continue;
    const extracted = extractCondition(match[1]);
    const method = inferAcceptanceMethod(extracted.text);
    items.push({
      id: `${referenceId}:checklist:${lineNumber}`,
      text: extracted.text,
      sourceLine: lineNumber,
      condition: extracted.condition,
      method,
      automation: ["visual", "document_review", "design_review", "market_review", "production_review", "legal_review", "community_review", "analytics_review", "release_readiness"].includes(method) ? "manual_only" : "candidate",
      evidenceRequired: evidenceForMethod(method),
    });
  }
  return items;
}

function parseRelated(
  lines: string[],
  relatedSection: Section | undefined,
  knownIds: Set<string>,
): string[] {
  if (!relatedSection) return [];
  const related: string[] = [];
  for (let lineNumber = relatedSection.lineStart + 1; lineNumber <= relatedSection.lineEnd; lineNumber += 1) {
    const line = lines[lineNumber - 1] ?? "";
    const linkPattern = /\[[^\]]+\]\(([^)]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = linkPattern.exec(line)) !== null) {
      const target = match[1];
      if (!target || /^[a-z]+:\/\//i.test(target) || target.startsWith("#")) continue;
      const id = referenceIdFromPath(target);
      if (knownIds.has(id) && !related.includes(id)) related.push(id);
    }
    const pathPattern = /`((?:references\/)?\d+-[^`]+\.md)`/g;
    while ((match = pathPattern.exec(line)) !== null) {
      const target = match[1];
      if (!target) continue;
      const id = referenceIdFromPath(target);
      if (knownIds.has(id) && !related.includes(id)) related.push(id);
    }
  }
  return related;
}

function findNamedSection(
  sections: Section[],
  name: RegExp,
): Section | undefined {
  return [...sections].reverse().find((section) => name.test(section.heading));
}

function parseReference(
  id: string,
  order: number,
  path: string,
  source: SourceText,
  knownIds: Set<string>,
): ReferenceDoc {
  const content = source.content;
  const lines = splitMarkdownLines(content);
  const scan = scanMarkdown(lines);
  const frontmatter = parseFrontmatter(lines);
  const titleHeading = scan.headings.find((heading) => heading.level === 1);
  const title = titleHeading?.text ?? frontmatter.values.name ?? id;
  const sections = buildSections(lines, scan.codeBlocks);
  const checklistSection = findNamedSection(sections, /^verification checklist$/i);
  const relatedSection = findNamedSection(sections, /^related references$/i);

  return {
    id,
    order,
    lifecycleStage: "unassigned",
    path,
    title,
    description: documentDescription(lines, frontmatter.values.description ?? "", titleHeading?.line),
    route: null,
    sections,
    checklist: parseChecklist(lines, checklistSection, id),
    related: parseRelated(lines, relatedSection, knownIds),
    lineCount: lines.length,
    contentHash: source.sha256,
    content,
  };
}

function parseRouteRows(content: string): RawRouteRow[] {
  const lines = splitMarkdownLines(content);
  const rows: RawRouteRow[] = [];
  let headerIndex = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (/\|\s*Task\s*\|/i.test(line) && /Primary reference/i.test(line)) {
      headerIndex = index;
      break;
    }
  }
  if (headerIndex < 0) return rows;

  for (let index = headerIndex + 2; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!line.trim().startsWith("|")) break;
    const cells = line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
    const task = cells[0];
    const primaryCell = cells[1];
    const companionsCell = cells[2] ?? "";
    if (!task || !primaryCell) continue;
    if (/^[-:\s]+$/.test(task)) continue;
    const primaryMatch = /references\/([^`)\s]+\.md)/i.exec(primaryCell);
    const primary = primaryMatch?.[1] ?? primaryCell.replace(/`/g, "").trim();
    const companions = [...companionsCell.matchAll(/(?:references\/)?(\d+-[^,\s`]+\.md|\d+)(?=,|\s|$)/g)]
      .map((match) => match[1] ?? "")
      .filter(Boolean);
    rows.push({ task, primary, companions, sourceLine: index + 1 });
  }
  return rows;
}

function resolveCompanionToken(
  token: string,
  references: ReferenceDoc[],
): string | null {
  if (/^\d+$/.test(token)) {
    return references.find((reference) => String(reference.order).padStart(2, "0") === token)?.id ?? null;
  }
  const id = referenceIdFromPath(token);
  return references.some((reference) => reference.id === id) ? id : null;
}

function buildRoutes(
  skillContent: string,
  references: ReferenceDoc[],
  warnings: string[],
): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const row of parseRouteRows(skillContent)) {
    const primary = referenceIdFromPath(row.primary);
    if (!references.some((reference) => reference.id === primary)) {
      warnings.push(`SKILL.md:${row.sourceLine} routes to missing reference ${primary}.`);
      continue;
    }
    const companions: string[] = [];
    for (const token of row.companions) {
      const resolved = resolveCompanionToken(token, references);
      if (!resolved) {
        warnings.push(`SKILL.md:${row.sourceLine} names unknown companion ${token}.`);
      } else if (resolved !== primary && !companions.includes(resolved)) {
        companions.push(resolved);
      }
    }
    routes.push({
      task: row.task,
      primary,
      companions,
      sourceLine: row.sourceLine,
    });
  }

  const routedIds = new Set(routes.map((route) => route.primary));
  for (const reference of references) {
    if (!routedIds.has(reference.id)) {
      warnings.push(`Reference ${reference.id} is not routed from SKILL.md.`);
    }
  }
  return routes;
}

function parseCapabilities(content: string, source: string): Capability[] {
  const lines = splitMarkdownLines(content);
  const capabilities: Capability[] = [];
  const usedIds = new Set<string>();

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!/\|\s*Capability\s*\|/i.test(line) || !/Minimum version/i.test(line)) continue;
    for (let rowIndex = index + 2; rowIndex < lines.length; rowIndex += 1) {
      const row = lines[rowIndex] ?? "";
      if (!row.trim().startsWith("|")) break;
      const cells = row
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim().replace(/`/g, ""));
      const label = cells[0];
      const rawMinimum = cells[1];
      const fallback = cells[2];
      const verificationRequired = cells[3];
      if (!label || !rawMinimum || !fallback || !verificationRequired) continue;
      if (/^[-:\s]+$/.test(label)) continue;
      const id = uniqueSlug(slugify(label), usedIds);
      const minimumVersion = /^\d+(?:\.\d+){0,2}$/.test(rawMinimum)
        ? normalizeGodotVersion(rawMinimum)
        : null;
      capabilities.push({
        id,
        label,
        rawMinimum,
        minimumVersion,
        fallback,
        verificationRequired,
        sourceLine: rowIndex + 1,
      });
    }
  }

  if (capabilities.length > 0 && source) {
    // The source is carried by the caller through documentationRange; capabilities use line numbers.
  }
  return capabilities;
}

function parseRelease(
  workflow: SourceText | null,
  metadataSource: ReleaseSource | null,
  changelogSource: SourceText | null,
  metadata: SkillMetadata,
  warnings: string[],
): ReleaseInfo {
  let name = metadata.displayName || metadata.name || "GodoMaster";
  let version = metadata.version;
  let description = metadata.description;
  if (metadataSource) {
    try {
      const parsed = JSON.parse(metadataSource.content) as Record<string, unknown>;
      if (typeof parsed.displayName === "string") name = parsed.displayName;
      else if (typeof parsed.name === "string") name = parsed.name;
      if (typeof parsed.version === "string") version = parsed.version;
      if (typeof parsed.description === "string") description = parsed.description;
    } catch {
      warnings.push(`${metadataSource.label} could not be parsed as JSON.`);
    }
  } else {
    warnings.push("skill.json is missing in the skill/repository root and no plugin metadata was found; release metadata falls back to SKILL.md.");
  }

  let min = "unknown";
  let max = "unknown";
  let rangeSource = "unknown";
  if (workflow) {
    const lines = splitMarkdownLines(workflow.content);
    for (let index = 0; index < lines.length; index += 1) {
      const range = parseDocumentationRange(lines[index] ?? "");
      if (!range) continue;
      min = range.min;
      max = range.max;
      rangeSource = `references/00-workflow-and-versioning.md:${index + 1}`;
      break;
    }
  }
  if (min === "unknown" || max === "unknown") {
    const fallbackRange = parseDocumentationRange(description);
    if (fallbackRange) {
      min = fallbackRange.min;
      max = fallbackRange.max;
      rangeSource = metadataSource ? metadataSource.label : "SKILL.md";
    }
  }
  if (min === "unknown" || max === "unknown") {
    warnings.push("Could not determine the documented Godot version range.");
  }

  const validationEvidence: ValidationEvidence[] = [];
  const limitations: string[] = [];
  if (changelogSource) {
    const lines = splitMarkdownLines(changelogSource.content);
    let start = 0;
    let end = lines.length;
    if (version) {
      const escapedVersion = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const releasePattern = new RegExp(`^##\\s+\\[?${escapedVersion}\\]?(?:\\s|$)`, "i");
      const releaseIndex = lines.findIndex((line) => releasePattern.test(line));
      if (releaseIndex >= 0) {
        start = releaseIndex + 1;
        const nextRelease = lines.slice(start).findIndex((line) => /^##\s+\[/.test(line));
        end = nextRelease >= 0 ? start + nextRelease : lines.length;
      } else {
        warnings.push(`CHANGELOG.md has no section for release ${version}.`);
      }
    }

    for (let index = start; index < end; index += 1) {
      const raw = lines[index] ?? "";
      const text = raw.replace(/^\s*[-*+]\s+/, "").trim();
      if (!text) continue;
      if (/\b(not independently|not verified|unverified|not run|limitation)\b/i.test(text)) {
        limitations.push(text);
        continue;
      }
      const versionMatch = /\bGodot\s+`?(\d+(?:\.\d+){0,2}(?:\.(?:stable|mono|official))?)`?/i.exec(text);
      if (!versionMatch?.[1]) continue;
      const engineVersion = normalizeGodotVersion(versionMatch[1]);
      if (!engineVersion) continue;
      let evidenceType: ValidationEvidence["evidenceType"] = "release_note";
      if (/\bCI\b|ci job/i.test(text)) evidenceType = "ci_job";
      else if (/\btests?\b|test run|parse|compile/i.test(text)) evidenceType = "test_run";
      else if (/\bmanual\b|playtest/i.test(text)) evidenceType = "manual_report";
      validationEvidence.push({
        engineVersion,
        scope: text,
        evidenceType,
        source: `CHANGELOG.md:${index + 1}`,
        status: "reported",
      });
    }
  } else {
    warnings.push("CHANGELOG.md is missing; no release validation evidence was indexed.");
  }

  return {
    name,
    version: version || "unknown",
    source: metadataSource ? metadataSource.label : "SKILL.md",
    documentationRange: { min, max, source: rangeSource },
    validationEvidence,
    limitations,
  };
}

function uniqueCodeBlocks(reference: ReferenceDoc): CodeBlock[] {
  const blocks = new Map<number, CodeBlock>();
  for (const section of reference.sections) {
    for (const block of section.codeBlocks) {
      if (!blocks.has(block.lineStart)) blocks.set(block.lineStart, block);
    }
  }
  return [...blocks.values()].sort((a, b) => a.lineStart - b.lineStart);
}

export function computeIndexHash(
  index: Pick<SkillIndex, "release" | "references" | "routes" | "capabilities"> & { lifecycle?: LifecycleStage[] },
  templates: unknown,
  searchAliases: unknown,
): string {
  return sha256(JSON.stringify({
    coverage: INDEX_HASH_COVERAGE,
    release: index.release,
    lifecycle: index.lifecycle ?? [],
    references: index.references,
    routes: index.routes,
    capabilities: index.capabilities,
    templates,
    searchAliases,
  }));
}

export async function buildIndex(
  skillRoot: string,
  options: BuildIndexOptions = {},
): Promise<SkillIndex> {
  const root = resolve(skillRoot);
  const skillSource = await readSource(root, "SKILL.md");
  const skillMetadata = parseSkillMetadata(skillSource.content);
  const metadataSource = await findReleaseSource(root, "skill.json");
  const changelogSource = await findReleaseSource(root, "CHANGELOG.md");

  let entries;
  try {
    entries = await readdir(resolve(root, "references"), { withFileTypes: true });
  } catch {
    throw new Error(`Canonical references directory is missing or inaccessible: ${resolve(root, "references")}`);
  }

  const referenceFiles = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
    .map((entry) => {
      const orderMatch = /^(\d+)-/.exec(entry.name);
      return {
        name: entry.name,
        order: orderMatch?.[1] ? Number(orderMatch[1]) : Number.MAX_SAFE_INTEGER,
      };
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

  const ids = referenceFiles.map((file) => referenceIdFromPath(file.name));
  const knownIds = new Set(ids);
  const references: ReferenceDoc[] = [];
  for (const file of referenceFiles) {
    const path = `references/${file.name}`;
    const source = await readSource(root, path);
    references.push(
      parseReference(referenceIdFromPath(file.name), file.order, path, source, knownIds),
    );
  }

  const warnings: string[] = [];
  const lifecycle = await parseLifecycle(root, references, warnings, options.requireLifecycle === true);
  if (!references.some((reference) => reference.order === 0)) {
    warnings.push("Reference 00-workflow-and-versioning is missing; acceptance plans cannot add the workflow contract.");
  }
  const routes = buildRoutes(skillSource.content, references, warnings);
  const byId = new Map(references.map((reference) => [reference.id, reference]));
  for (const route of routes) {
    const reference = byId.get(route.primary);
    if (reference) reference.route = route;
  }

  const workflow = references.find((reference) => reference.order === 0) ?? null;
  const workflowSource = workflow
    ? { content: workflow.content, sha256: workflow.contentHash }
    : null;
  const capabilities = workflowSource
    ? parseCapabilities(workflowSource.content, workflow?.path ?? "")
    : [];
  const release = parseRelease(
    workflowSource,
    metadataSource,
    changelogSource,
    skillMetadata,
    warnings,
  );

  for (const reference of references) {
    if (reference.checklist.length === 0) {
      warnings.push(`Reference ${reference.id} has no parseable Verification Checklist.`);
    }
  }

  const checklistItemCount = references.reduce(
    (total, reference) => total + reference.checklist.length,
    0,
  );
  const codeBlockCount = references.reduce(
    (total, reference) => total + uniqueCodeBlocks(reference).length,
    0,
  );
  let templates: ReturnType<typeof listReviewedCodeTemplates>;
  try {
    templates = options.templateUrl ? listReviewedCodeTemplates(options.templateUrl) : listReviewedCodeTemplates();
  } catch (error) {
    throw new GodoMasterError(`Required code templates could not be loaded: ${error instanceof Error ? error.message : String(error)}`, {
      code: "INTERNAL_ERROR",
      cause: error,
    });
  }
  let aliases: ReturnType<typeof loadSearchAliases>;
  try {
    aliases = options.aliasesUrl ? loadSearchAliases(options.aliasesUrl) : loadSearchAliases();
  } catch (error) {
    throw new GodoMasterError(`Required search aliases could not be loaded: ${error instanceof Error ? error.message : String(error)}`, {
      code: "INTERNAL_ERROR",
      cause: error,
    });
  }

  const indexHash = computeIndexHash({ release, lifecycle, references, routes, capabilities }, templates, aliases);
  const freshness = await fingerprintSkillSources(root, options);

  return {
    release,
    lifecycle,
    references,
    routes,
    capabilities,
    templates,
    searchAliases: aliases,
    freshness: {
      builtAt: new Date().toISOString(),
      sourceFileCount: freshness.fileCount,
      sourceFingerprint: freshness.fingerprint,
    },
    warnings,
    stats: {
      referenceCount: references.length,
      checklistItemCount,
      codeBlockCount,
      indexHash,
    },
  };
}
