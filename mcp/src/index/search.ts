import { readFileSync } from "node:fs";
import { sha256 } from "./markdown.js";
import type {
  ReferenceDoc,
  SearchOutput,
  SearchResult,
  SkillIndex,
} from "../types.js";

export type SearchContentType = SearchResult["contentType"];

export interface SearchKnowledgeInput {
  query: string;
  referenceIds?: string[] | undefined;
  contentTypes?: SearchContentType[] | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
}

export interface AliasData {
  version: number;
  aliases: Record<string, string[]>;
}

const DEFAULT_ALIAS_URL = new URL("../../data/search-aliases.json", import.meta.url);
const ALIAS_CACHE = new Map<string, { fingerprint: string; data: AliasData }>();

interface CorpusEntry {
  reference: ReferenceDoc;
  sourcePath: string;
  sectionId?: string;
  contentType: SearchContentType;
  title: string;
  text: string;
  lineStart: number;
  lineEnd: number;
}

const CONTENT_TYPE_ORDER: Record<SearchContentType, number> = {
  heading: 0,
  route: 1,
  checklist: 2,
  prose: 3,
  code: 4,
};

export function loadSearchAliases(url: URL = DEFAULT_ALIAS_URL): AliasData {
  const key = url.href;
  const raw = readFileSync(url, "utf8");
  const fingerprint = sha256(raw);
  const cached = ALIAS_CACHE.get(key);
  if (cached?.fingerprint === fingerprint) return cached.data;

  const parsed = JSON.parse(raw) as Partial<AliasData>;
  if (!Number.isInteger(parsed.version) || (parsed.version ?? 0) < 1) {
    throw new Error("search-aliases.json must declare a positive integer version.");
  }
  if (!parsed.aliases || typeof parsed.aliases !== "object" || Array.isArray(parsed.aliases)) {
    throw new Error("search-aliases.json must contain an aliases object.");
  }
  const aliases: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(parsed.aliases)) {
    if (!key.trim() || !Array.isArray(values) || !values.every((value) => typeof value === "string" && value.trim().length > 0)) {
      throw new Error("search-aliases.json contains an invalid alias entry.");
    }
    const normalizedKey = key.toLowerCase();
    if (normalizedKey in aliases) throw new Error(`search-aliases.json contains duplicate alias: ${key}`);
    aliases[normalizedKey] = [...values];
  }
  const data = { version: parsed.version as number, aliases };
  ALIAS_CACHE.set(key, { fingerprint, data });
  return data;
}

export function tokenize(value: string): string[] {
  const matches = value.toLowerCase().match(
    /[\p{Script=Han}]+|[a-z_][a-z0-9_]*|\d+(?:\.\d+)+(?:\+)?/gu,
  );
  return matches ?? [];
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function countOccurrences(value: string, term: string): number {
  if (!term) return 0;
  let count = 0;
  let offset = 0;
  while (offset <= value.length - term.length) {
    const index = value.indexOf(term, offset);
    if (index < 0) break;
    count += 1;
    offset = index + Math.max(1, term.length);
  }
  return count;
}

export function expandQueryTerms(
  query: string,
  searchAliases: SkillIndex["searchAliases"],
): { terms: string[]; aliasesUsed: string[] } {
  const normalizedQuery = query.trim().toLowerCase();
  const originalTerms = tokenize(query);
  const terms = [...originalTerms];
  const aliasesUsed: string[] = [];

  const aliases = searchAliases.aliases;


  for (const [alias, targets] of Object.entries(aliases)) {
    const isCjk = /\p{Script=Han}/u.test(alias);
    const applies = isCjk
      ? normalizedQuery.includes(alias)
      : originalTerms.includes(alias) || normalizedQuery.includes(` ${alias} `) || normalizedQuery === alias;
    if (!applies) continue;
    aliasesUsed.push(alias);
    for (const target of targets) {
      for (const term of tokenize(target)) {
        if (!terms.includes(term)) terms.push(term);
      }
    }
  }

  return { terms, aliasesUsed };
}

function buildCorpus(index: SkillIndex): CorpusEntry[] {
  const entries: CorpusEntry[] = [];
  for (const reference of index.references) {
    if (reference.route) {
      entries.push({
        reference,
        sourcePath: "SKILL.md",
        contentType: "route",
        title: reference.route.task,
        text: `${reference.route.task} ${reference.route.primary} ${reference.route.companions.join(" ")}`,
        lineStart: reference.route.sourceLine,
        lineEnd: reference.route.sourceLine,
      });
    }

    for (const section of reference.sections) {
      entries.push({
        reference,
        sourcePath: reference.path,
        sectionId: section.id,
        contentType: "heading",
        title: section.heading,
        text: `${section.heading} ${section.headingPath.join(" ")}`,
        lineStart: section.lineStart,
        lineEnd: section.lineStart,
      });
      if (section.excerpt) {
        entries.push({
          reference,
          sourcePath: reference.path,
          sectionId: section.id,
          contentType: "prose",
          title: section.heading,
          text: section.excerpt,
          lineStart: Math.min(section.lineStart + 1, section.lineEnd),
          lineEnd: section.lineEnd,
        });
      }

      for (const block of section.codeBlocks) {
        const duplicate = entries.some(
          (entry) =>
            entry.reference.id === reference.id &&
            entry.contentType === "code" &&
            entry.lineStart === block.lineStart,
        );
        if (duplicate) continue;
        entries.push({
          reference,
          sourcePath: reference.path,
          sectionId: section.id,
          contentType: "code",
          title: section.heading,
          text: `${block.language} ${block.content}`,
          lineStart: block.lineStart,
          lineEnd: block.lineEnd,
        });
      }
    }

    for (const item of reference.checklist) {
      entries.push({
        reference,
        sourcePath: reference.path,
        sectionId: "verification-checklist",
        contentType: "checklist",
        title: "Verification Checklist",
        text: `${item.text} ${item.condition ?? ""} ${item.method}`,
        lineStart: item.sourceLine,
        lineEnd: item.sourceLine,
      });
    }
  }
  return entries;
}

const CORPUS_CACHE = new WeakMap<SkillIndex, CorpusEntry[]>();

function corpusFor(index: SkillIndex): CorpusEntry[] {
  const cached = CORPUS_CACHE.get(index);
  if (cached) return cached;
  const corpus = buildCorpus(index);
  CORPUS_CACHE.set(index, corpus);
  return corpus;
}

function snippetFor(text: string, terms: string[]): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  let firstIndex = -1;
  for (const term of terms) {
    const index = normalized.toLowerCase().indexOf(term);
    if (index >= 0 && (firstIndex < 0 || index < firstIndex)) firstIndex = index;
  }
  if (firstIndex < 0) return normalized.slice(0, 220);
  const start = Math.max(0, firstIndex - 70);
  const end = Math.min(normalized.length, firstIndex + 150);
  return `${start > 0 ? "…" : ""}${normalized.slice(start, end).trim()}${end < normalized.length ? "…" : ""}`;
}

function scoreEntry(
  entry: CorpusEntry,
  terms: string[],
  normalizedQuery: string,
): { score: number; matchedTerms: string[] } | null {
  const title = entry.title.toLowerCase();
  const text = entry.text.toLowerCase();
  const titleWeight: Record<SearchContentType, number> = {
    heading: 10,
    route: 8,
    checklist: 6,
    prose: 4,
    code: 2,
  };
  const textWeight: Record<SearchContentType, number> = {
    heading: 5,
    route: 5,
    checklist: 4,
    prose: 2,
    code: 1,
  };
  let score = 0;
  const matchedTerms: string[] = [];

  for (const term of terms) {
    const titleHits = countOccurrences(title, term);
    const textHits = countOccurrences(text, term);
    if (titleHits === 0 && textHits === 0) continue;
    matchedTerms.push(term);
    score += Math.min(titleHits, 3) * titleWeight[entry.contentType];
    score += Math.min(textHits, 5) * textWeight[entry.contentType];
  }

  if (matchedTerms.length === 0) return null;
  if (matchedTerms.length === terms.length) score += 8;
  if (normalizedQuery && normalizedQuery.length > 1) {
    if (title.includes(normalizedQuery)) score += 14;
    else if (text.includes(normalizedQuery)) score += 6;
  }
  return { score, matchedTerms };
}

function normalizeLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 20;
  return Math.min(100, Math.max(1, Math.floor(value)));
}

function normalizeOffset(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

export function searchKnowledge(
  index: SkillIndex,
  input: SearchKnowledgeInput,
): SearchOutput {
  const query = input.query.trim();
  const { terms } = expandQueryTerms(query, index.searchAliases);
  const referenceFilter = input.referenceIds ? new Set(input.referenceIds) : null;
  const typeFilter = input.contentTypes ? new Set<SearchContentType>(input.contentTypes) : null;
  const matches: Array<SearchResult & { order: number }> = [];

  if (query && terms.length > 0) {
    for (const entry of corpusFor(index)) {
      if (referenceFilter && !referenceFilter.has(entry.reference.id)) continue;
      if (typeFilter && !typeFilter.has(entry.contentType)) continue;
      const scored = scoreEntry(entry, terms, query.toLowerCase());
      if (!scored) continue;
      const result: SearchResult = {
        score: scored.score,
        referenceId: entry.reference.id,
        sourcePath: entry.sourcePath,
        title: entry.title,
        snippet: snippetFor(entry.text, scored.matchedTerms),
        lineStart: entry.lineStart,
        lineEnd: entry.lineEnd,
        contentType: entry.contentType,
        matchedTerms: scored.matchedTerms,
      };
      if (entry.sectionId) result.sectionId = entry.sectionId;
      matches.push({ ...result, order: entry.reference.order });
    }
  }

  matches.sort((left, right) => {
    if (left.score !== right.score) return right.score - left.score;
    if (left.order !== right.order) return left.order - right.order;
    if (left.lineStart !== right.lineStart) return left.lineStart - right.lineStart;
    const typeDifference = CONTENT_TYPE_ORDER[left.contentType] - CONTENT_TYPE_ORDER[right.contentType];
    if (typeDifference !== 0) return typeDifference;
    const sectionDifference = compareText(left.sectionId ?? "", right.sectionId ?? "");
    if (sectionDifference !== 0) return sectionDifference;
    return compareText(left.title, right.title);
  });

  const limit = normalizeLimit(input.limit);
  const offset = normalizeOffset(input.offset);
  const page = matches.slice(offset, offset + limit).map(({ order: _order, ...result }) => result);
  const output: SearchOutput = {
    query: input.query,
    expandedTerms: terms,
    results: page,
    total: matches.length,
    searchMode: "lexical_with_aliases",
  };
  const nextOffset = offset + page.length;
  if (nextOffset < matches.length) output.nextOffset = nextOffset;
  return output;
}
