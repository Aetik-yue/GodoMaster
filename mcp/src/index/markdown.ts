import { createHash } from "node:crypto";

export interface MarkdownHeading {
  level: number;
  text: string;
  line: number;
}

export interface MarkdownCodeBlock {
  language: string;
  lineStart: number;
  lineEnd: number;
  content: string;
  contentHash: string;
}

export interface MarkdownScan {
  headings: MarkdownHeading[];
  codeBlocks: MarkdownCodeBlock[];
  fencedLines: Set<number>;
}

export interface Frontmatter {
  values: Record<string, string>;
  lineEnd: number;
}

export function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

export function splitMarkdownLines(content: string): string[] {
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, " ")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
  return slug || "section";
}

export function parseFrontmatter(lines: string[]): Frontmatter {
  const values: Record<string, string> = {};
  if (lines[0]?.trim() !== "---") return { values, lineEnd: 0 };

  let end = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]?.trim() === "---" || lines[index]?.trim() === "...") {
      end = index;
      break;
    }
  }
  if (end < 0) return { values, lineEnd: 0 };

  for (let index = 1; index < end; index += 1) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[index] ?? "");
    if (!match) continue;
    const key = match[1];
    if (!key) continue;
    let value = (match[2] ?? "").trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return { values, lineEnd: end + 1 };
}

export function scanMarkdown(lines: string[]): MarkdownScan {
  const headings: MarkdownHeading[] = [];
  const codeBlocks: MarkdownCodeBlock[] = [];
  const fencedLines = new Set<number>();

  let fence: { marker: string; length: number; lineStart: number; language: string } | null = null;
  let contentLines: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const lineNumber = index + 1;

    if (fence) {
      fencedLines.add(lineNumber);
      const closePattern = new RegExp(`^\\s{0,3}${fence.marker}{${fence.length},}\\s*$`);
      if (closePattern.test(line)) {
        const content = contentLines.join("\n");
        codeBlocks.push({
          language: fence.language,
          lineStart: fence.lineStart,
          lineEnd: lineNumber,
          content,
          contentHash: sha256(content),
        });
        fence = null;
        contentLines = [];
      } else {
        contentLines.push(line);
      }
      continue;
    }

    const openMatch = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (openMatch) {
      const markerRun = openMatch[1] ?? "```";
      const marker = markerRun[0] ?? "`";
      const info = (openMatch[2] ?? "").trim();
      fence = {
        marker,
        length: markerRun.length,
        lineStart: lineNumber,
        language: info.split(/\s+/)[0]?.toLowerCase() ?? "",
      };
      fencedLines.add(lineNumber);
      continue;
    }

    const headingMatch = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (headingMatch) {
      headings.push({
        level: headingMatch[1]?.length ?? 1,
        text: (headingMatch[2] ?? "").replace(/\s+#+\s*$/, "").trim(),
        line: lineNumber,
      });
    }
  }

  if (fence) {
    const content = contentLines.join("\n");
    codeBlocks.push({
      language: fence.language,
      lineStart: fence.lineStart,
      lineEnd: lines.length,
      content,
      contentHash: sha256(content),
    });
  }

  return { headings, codeBlocks, fencedLines };
}

export function compactProse(lines: string[], maxChars = 280): string {
  const prose = lines.join(" ").replace(/\s+/g, " ").trim();
  if (prose.length <= maxChars) return prose;
  return `${prose.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

export function uniqueSlug(base: string, used: Set<string>): string {
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

export function normalizeReferencePath(value: string): string {
  return value.trim().replace(/\\/g, "/").replace(/^\.\//, "");
}

export function referenceIdFromPath(value: string): string {
  const normalized = normalizeReferencePath(value);
  const basename = normalized.split("/").pop() ?? normalized;
  return basename.replace(/\.md$/i, "");
}
