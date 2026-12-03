import type { AcceptanceItem, ReferenceDoc, Section, SkillIndex } from "../types.js";

export type ReferencePart = "overview" | "checklist" | "full" | "section";

export interface GetReferenceInput {
  referenceId: string;
  sectionId?: string | undefined;
  part?: ReferencePart | undefined;
  includeRelated?: boolean | undefined;
  maxChars?: number | undefined;
}

export interface ReferenceSectionSummary {
  id: string;
  heading: string;
  headingPath: string[];
  level: number;
  lineStart: number;
  lineEnd: number;
  excerpt: string;
  codeBlockCount: number;
}

export interface RelatedReferenceSummary {
  id: string;
  title: string;
  path: string;
}

export interface ReferenceOutput {
  referenceId: string;
  title: string;
  path: string;
  part: ReferencePart;
  content: string;
  lineStart: number;
  lineEnd: number;
  truncated: boolean;
  maxChars: number;
  contentHash: string;
  sections: ReferenceSectionSummary[];
  checklist: AcceptanceItem[];
  related: RelatedReferenceSummary[];
}

export function findReference(index: SkillIndex, referenceId: string): ReferenceDoc {
  const value = referenceId.trim();
  const exact = index.references.find((reference) => reference.id === value);
  if (exact) return exact;
  const caseInsensitive = index.references.find(
    (reference) => reference.id.toLowerCase() === value.toLowerCase(),
  );
  if (caseInsensitive) return caseInsensitive;
  const basename = value.replace(/\\/g, "/").split("/").pop()?.replace(/\.md$/i, "");
  if (basename) {
    const byBasename = index.references.find(
      (reference) => reference.id.toLowerCase() === basename.toLowerCase(),
    );
    if (byBasename) return byBasename;
  }
  if (/^\d+$/.test(value)) {
    const order = Number(value);
    const byOrder = index.references.find((reference) => reference.order === order);
    if (byOrder) return byOrder;
  }
  throw new Error(`Unknown reference: ${referenceId}`);
}

function sectionSummary(section: Section): ReferenceSectionSummary {
  return {
    id: section.id,
    heading: section.heading,
    headingPath: [...section.headingPath],
    level: section.level,
    lineStart: section.lineStart,
    lineEnd: section.lineEnd,
    excerpt: section.excerpt,
    codeBlockCount: section.codeBlocks.length,
  };
}

function overviewContent(reference: ReferenceDoc): string {
  const lines = [
    `# ${reference.title}`,
    "",
    reference.description,
    "",
    `Source: ${reference.path}`,
    `SHA-256: ${reference.contentHash}`,
  ];
  if (reference.route) {
    lines.push("", `Route: ${reference.route.task}`);
  }
  if (reference.sections.length > 0) {
    lines.push("", "## Sections");
    for (const section of reference.sections) {
      const indent = "  ".repeat(Math.max(0, section.level - 1));
      lines.push(`${indent}- ${section.heading} (${section.id}; lines ${section.lineStart}-${section.lineEnd})`);
    }
  }
  lines.push(
    "",
    `Verification checklist: ${reference.checklist.length} item(s). Use part=checklist to read them.`,
  );
  return lines.join("\n");
}

function checklistContent(reference: ReferenceDoc): string {
  const lines = [
    `# ${reference.title} — Verification Checklist`,
    "",
    `Source: ${reference.path}`,
  ];
  for (const item of reference.checklist) {
    const condition = item.condition ? ` [if ${item.condition}]` : "";
    lines.push(
      `- [ ] ${item.text}${condition} (${reference.path}:${item.sourceLine}; ${item.method}; ${item.automation})`,
    );
  }
  if (reference.checklist.length === 0) lines.push("", "No checklist items were parsed.");
  return lines.join("\n");
}

function truncateContent(content: string, maxChars: number): { content: string; truncated: boolean } {
  if (content.length <= maxChars) return { content, truncated: false };
  const marker = "\n… [truncated]";
  if (maxChars <= marker.length) {
    return { content: content.slice(0, maxChars), truncated: true };
  }
  return {
    content: `${content.slice(0, maxChars - marker.length).trimEnd()}${marker}`,
    truncated: true,
  };
}

export function getReference(index: SkillIndex, input: GetReferenceInput): ReferenceOutput {
  const reference = findReference(index, input.referenceId);
  const part = input.part ?? (input.sectionId ? "section" : "overview");
  const maxChars = input.maxChars ?? 30_000;
  if (!Number.isFinite(maxChars) || maxChars < 1) {
    throw new Error("maxChars must be a positive finite number.");
  }
  const boundedMaxChars = Math.min(100_000, Math.floor(maxChars));

  let selectedSection: Section | undefined;
  if (part === "section") {
    if (!input.sectionId) throw new Error("sectionId is required when part=section.");
    selectedSection = reference.sections.find((section) => section.id === input.sectionId);
    if (!selectedSection) throw new Error(`Unknown section ${input.sectionId} in ${reference.id}.`);
  }

  let content: string;
  let lineStart: number;
  let lineEnd: number;
  switch (part) {
    case "full":
      content = reference.content;
      lineStart = 1;
      lineEnd = reference.lineCount;
      break;
    case "checklist":
      content = checklistContent(reference);
      lineStart = reference.checklist[0]?.sourceLine ?? 1;
      lineEnd = reference.checklist[reference.checklist.length - 1]?.sourceLine ?? reference.lineCount;
      break;
    case "section": {
      if (!selectedSection) throw new Error("sectionId is required when part=section.");
      const lines = reference.content.split(/\r?\n/);
      content = lines.slice(selectedSection.lineStart - 1, selectedSection.lineEnd).join("\n");
      lineStart = selectedSection.lineStart;
      lineEnd = selectedSection.lineEnd;
      break;
    }
    case "overview":
      content = overviewContent(reference);
      lineStart = 1;
      lineEnd = reference.lineCount;
      break;
  }

  const related = input.includeRelated
    ? reference.related
        .map((id) => index.references.find((candidate) => candidate.id === id))
        .filter((candidate): candidate is ReferenceDoc => candidate !== undefined)
        .map((candidate) => ({ id: candidate.id, title: candidate.title, path: candidate.path }))
    : [];
  if (input.includeRelated && related.length > 0) {
    content += `\n\n## Related References\n${related.map((item) => `- ${item.title} (${item.id})`).join("\n")}`;
  }

  const truncated = truncateContent(content, boundedMaxChars);
  return {
    referenceId: reference.id,
    title: reference.title,
    path: reference.path,
    part,
    content: truncated.content,
    lineStart,
    lineEnd,
    truncated: truncated.truncated,
    maxChars: boundedMaxChars,
    contentHash: reference.contentHash,
    sections: reference.sections.map(sectionSummary),
    checklist: part === "checklist" ? reference.checklist.map((item) => ({ ...item })) : [],
    related,
  };
}
