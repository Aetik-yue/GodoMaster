import { lstat, realpath } from "node:fs/promises";
import { extname } from "node:path";
import {
  findProjectSetting,
  parseProjectConfig,
  summarizeProjectConfig,
  type ProjectSetting,
} from "./index/project-config.js";
import { displayPath, readTextFile, resolveSafePath, walkTextFiles } from "./lib/safe-fs.js";
import { parseGodotVersion, versionSupports, type ParsedGodotVersion } from "./godot/version.js";
import { GodoMasterError } from "./errors.js";
import { sha256 } from "./index/markdown.js";
import type { SkillIndex, StaticAuditOptions, StaticAuditOutput, StaticFinding } from "./types.js";

const MAX_FILES = 2_000;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FINDINGS = 500;
const MAX_FINDING_CHARS = 24_000;
const SCAN_EXTENSIONS = new Set(["godot", "gd", "tscn", "tres", "gdshader", "shader", "cfg", "gitignore"]);
const RESOURCE_REFERENCE_EXTENSIONS = new Set([".gd", ".tscn", ".tres", ".godot", ".cfg", ".gdshader", ".shader"]);

interface TextFile {
  path: string;
  content: string;
  contentHash?: string;
  relativePath: string;
}

interface VersionSensitiveApi {
  api: string;
  minimumVersion: string;
  pattern: RegExp;
  source: "builtin" | "index";
  sourceLine?: number;
}

const BUILTIN_VERSION_APIS: VersionSensitiveApi[] = [
  {
    api: "@export_storage",
    minimumVersion: "4.4",
    pattern: /@export_storage\b/,
    source: "builtin",
  },
  {
    api: "NavigationAgent2D.avoidance_enabled",
    minimumVersion: "4.4",
    pattern: /\bNavigationAgent2D\s*\.\s*avoidance_enabled\b/,
    source: "builtin",
  },
  {
    api: "NavigationAgent3D.avoidance_enabled",
    minimumVersion: "4.4",
    pattern: /\bNavigationAgent3D\s*\.\s*avoidance_enabled\b/,
    source: "builtin",
  },
];

function parseEngineVersion(value: string): { version: ParsedGodotVersion; label: string } | null {
  const label = value.trim();
  const version = parseGodotVersion(label);
  return version ? { version, label } : null;
}

function maskGdscriptNonCode(content: string): { callsSource: string; codeMask: string } {
  const callsSource = content.split("");
  const codeMask = content.split("");
  let index = 0;
  while (index < content.length) {
    const character = content[index] ?? "";
    if (character === "#" || (character === "/" && content[index + 1] === "/")) {
      while (index < content.length && content[index] !== "\n") {
        callsSource[index] = " ";
        codeMask[index] = " ";
        index += 1;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      const delimiter = content.startsWith(character.repeat(3), index) ? character.repeat(3) : character;
      for (let offset = 0; offset < delimiter.length; offset += 1) codeMask[index + offset] = " ";
      index += delimiter.length;
      while (index < content.length) {
        if (content[index] === "\\") {
          codeMask[index] = " ";
          if (index + 1 < content.length && content[index + 1] !== "\n") codeMask[index + 1] = " ";
          index += 2;
          continue;
        }
        if (content.startsWith(delimiter, index)) {
          for (let offset = 0; offset < delimiter.length; offset += 1) codeMask[index + offset] = " ";
          index += delimiter.length;
          break;
        }
        if (content[index] !== "\n") codeMask[index] = " ";
        index += 1;
      }
      continue;
    }
    index += 1;
  }
  return { callsSource: callsSource.join(""), codeMask: codeMask.join("") };
}

function capabilityApis(index: SkillIndex): VersionSensitiveApi[] {
  const apis: VersionSensitiveApi[] = [];
  for (const capability of index.capabilities) {
    if (!capability.minimumVersion || !parseGodotVersion(capability.minimumVersion)) continue;
    for (const match of capability.rawMinimum.matchAll(/`([^`]+)`/g)) {
      const api = match[1]?.trim();
      if (!api || (!api.startsWith("@") && !api.includes("."))) continue;
      if (!/^[@A-Za-z_][A-Za-z0-9_@]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(api)) continue;
      const escaped = api.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      apis.push({
        api,
        minimumVersion: capability.minimumVersion,
        pattern: new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`),
        source: "index",
        sourceLine: capability.sourceLine,
      });
    }
  }
  return apis;
}

function maskShaderNonCode(content: string): string {
  const masked = content.split("");
  let index = 0;
  while (index < content.length) {
    if (content.startsWith("//", index)) {
      while (index < content.length && content[index] !== "\n") {
        masked[index] = " ";
        index += 1;
      }
      continue;
    }
    if (content.startsWith("/*", index)) {
      masked[index] = " ";
      masked[index + 1] = " ";
      index += 2;
      while (index < content.length && !content.startsWith("*/", index)) {
        if (content[index] !== "\n") masked[index] = " ";
        index += 1;
      }
      if (index < content.length) {
        masked[index] = " ";
        masked[index + 1] = " ";
        index += 2;
      }
      continue;
    }
    if (content[index] === '"' || content[index] === "'") {
      const delimiter = content[index] as string;
      while (index < content.length) {
        if (content[index] === "\\") {
          masked[index] = " ";
          if (index + 1 < content.length) masked[index + 1] = " ";
          index += 2;
          continue;
        }
        masked[index] = " ";
        index += 1;
        if (content[index - 1] === delimiter) break;
      }
      continue;
    }
    index += 1;
  }
  return masked.join("");
}

function maskResourceComments(content: string): string {
  const masked = content.split("");
  let quote = "";
  let index = 0;
  while (index < content.length) {
    const character = content[index] ?? "";
    if (quote) {
      if (character === "\\") {
        index += 2;
        continue;
      }
      if (character === quote) quote = "";
      index += 1;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      index += 1;
      continue;
    }
    if (character === ";" || character === "#" || content.startsWith("//", index)) {
      while (index < content.length && content[index] !== "\n") {
        masked[index] = " ";
        index += 1;
      }
      continue;
    }
    if (content.startsWith("/*", index)) {
      masked[index] = " ";
      masked[index + 1] = " ";
      index += 2;
      while (index < content.length && !content.startsWith("*/", index)) {
        if (content[index] !== "\n") masked[index] = " ";
        index += 1;
      }
      if (index < content.length) {
        masked[index] = " ";
        masked[index + 1] = " ";
        index += 2;
      }
      continue;
    }
    index += 1;
  }
  return masked.join("");
}

function collectResourceReferences(file: TextFile, references: Set<string>): void {
  const extension = extname(file.path).toLowerCase();
  if (!RESOURCE_REFERENCE_EXTENSIONS.has(extension)) return;
  const source = extension === ".gd"
    ? maskGdscriptNonCode(file.content).callsSource
    : maskResourceComments(file.content);
  for (const match of source.matchAll(/res:\/\/[^"'\s)\]}]+/g)) {
    references.add(match[0]);
  }
}

function coversGodotDirectory(pattern: string): boolean {
  if (!pattern || pattern.startsWith("!")) return false;
  return /^(?:\*\*\/)?\.godot(?:\/(?:\*\*|\*))?\/?$/.test(pattern)
    || /^\/\.godot(?:\/(?:\*\*|\*))?\/?$/.test(pattern);
}

function isDynamicReference(value: string): boolean {
  const trimmed = value.trim();
  return (
    !trimmed.startsWith("res://") ||
    trimmed.length === "res://".length ||
    /[{}%$]|\b(?:var|const|format|str|load|preload)\b|\+/.test(trimmed) ||
    /[\*\?]/.test(trimmed)
  );
}

async function referencePathStatus(
  root: string,
  reference: string,
): Promise<"file" | "missing" | "unsafe" | "io_error" | "other"> {
  try {
    const safePath = await resolveSafePath(root, reference.slice("res://".length));
    const stats = await lstat(safePath);
    return stats.isFile() ? "file" : "other";
  } catch (error) {
    if (error instanceof GodoMasterError) {
      if (error.code === "PATH_FORBIDDEN") return "unsafe";
      if (error.code === "NOT_FOUND") return "missing";
      if (error.code === "IO_ERROR") return "io_error";
    }
    return "missing";
  }
}

function checkReference(
  findings: StaticFinding[],
  root: string,
  file: TextFile,
  line: number,
  reference: string,
  ruleId: string,
  label: string,
): Promise<void> {
  if (!reference.startsWith("res://")) {
    findings.push({
      ruleId,
      status: "warn",
      confidence: "heuristic",
      file: file.relativePath,
      line,
      message: `${label} is not a project-local res:// path; it was not checked.`,
      evidence: reference,
    });
    return Promise.resolve();
  }
  if (isDynamicReference(reference)) {
    findings.push({
      ruleId: `${ruleId}.dynamic`,
      status: "warn",
      confidence: "heuristic",
      file: file.relativePath,
      line,
      message: `${label} uses a dynamic path; static existence cannot be verified.`,
      evidence: reference,
    });
    return Promise.resolve();
  }
  return referencePathStatus(root, reference).then((status) => {
    if (status === "file") return;
    findings.push({
      ruleId: `${ruleId}.${status}`,
      status: status === "missing" ? "fail" : "warn",
      confidence: status === "missing" ? "definite" : "heuristic",
      file: file.relativePath,
      line,
      message:
        status === "missing"
          ? `${label} points to a missing file.`
          : status === "io_error"
            ? `${label} could not be inspected because the path is inaccessible; existence is unknown.`
            : `${label} points outside the allowed text-file scope.`,
      evidence: reference,
    });
  });
}

function findClosingParenthesis(content: string, openIndex: number): number {
  let depth = 0;
  let quote = "";
  for (let index = openIndex; index < content.length; index += 1) {
    const character = content[index] ?? "";
    if (quote) {
      if (character === "\\") {
        index += 1;
        continue;
      }
      if (character === quote) quote = "";
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      continue;
    }
    if (character === "#" || (character === "/" && content[index + 1] === "/")) {
      const newline = content.indexOf("\n", index);
      if (newline === -1) return -1;
      index = newline;
      continue;
    }
    if (character === "(") depth += 1;
    if (character === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function lineAt(content: string, offset: number): number {
  let line = 1;
  for (let index = 0; index < offset; index += 1) {
    if (content[index] === "\n") line += 1;
  }
  return line;
}

async function inspectGdscript(
  root: string,
  file: TextFile,
  findings: StaticFinding[],
  resourceGraph: Map<string, Set<string>>,
): Promise<void> {
  const sourceResource = `res://${file.relativePath}`;
  const targets = resourceGraph.get(sourceResource) ?? new Set<string>();
  resourceGraph.set(sourceResource, targets);
  const { callsSource, codeMask } = maskGdscriptNonCode(file.content);
  const calls = /(?<![A-Za-z0-9_.])(?:preload|load|ResourceLoader\s*\.\s*load)\s*\(/g;
  for (const match of callsSource.matchAll(calls)) {
    if (codeMask[match.index ?? 0] === " ") continue;
    const openIndex = (match.index ?? 0) + match[0].length - 1;
    const closeIndex = findClosingParenthesis(callsSource, openIndex);
    if (closeIndex === -1) {
      findings.push({
        ruleId: "resource.dynamic",
        status: "warn",
        confidence: "heuristic",
        file: file.relativePath,
        line: lineAt(callsSource, match.index ?? 0),
        message: "Resource load call could not be parsed; its path was not verified.",
        evidence: match[0].trim(),
      });
      continue;
    }
    const argument = callsSource.slice(openIndex + 1, closeIndex).trim();
    const literal = argument.match(/^["'](res:\/\/[^"']+)["'](?:\s*(?:as\s+[\w.]+)?)?$/);
    if (!literal?.[1]) {
      findings.push({
        ruleId: "resource.dynamic",
        status: "warn",
        confidence: "heuristic",
        file: file.relativePath,
        line: lineAt(callsSource, match.index ?? 0),
        message: "Dynamic resource path detected; static existence cannot be verified.",
        evidence: argument.slice(0, 160),
      });
      continue;
    }
    targets.add(literal[1]);
    await checkReference(
      findings,
      root,
      file,
      lineAt(callsSource, match.index ?? 0),
      literal[1],
      "resource.load",
      "Resource load",
    );
  }

  for (const match of callsSource.matchAll(/@export_file(?:_var)?\s*\(\s*(["'])(res:\/\/[^"']+)\1\s*\)/g)) {
    const reference = match[2];
    if (!reference || match.index === undefined) continue;
    targets.add(reference);
    await checkReference(
      findings,
      root,
      file,
      lineAt(callsSource, match.index),
      reference,
      "resource.export_file",
      "Exported file",
    );
  }
}

async function inspectTscn(
  root: string,
  file: TextFile,
  findings: StaticFinding[],
  resourceGraph: Map<string, Set<string>>,
  ruleId = "scene.ext_resource",
  label = "ExtResource",
): Promise<void> {
  const sourceResource = `res://${file.relativePath}`;
  const targets = resourceGraph.get(sourceResource) ?? new Set<string>();
  resourceGraph.set(sourceResource, targets);
  const lines = file.content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!/^\s*\[ext_resource\b/.test(line)) continue;
    const pathMatch = line.match(/\bpath\s*=\s*["']([^"']+)["']/);
    if (!pathMatch?.[1]) {
      findings.push({
        ruleId: `${ruleId}.path`,
        status: "warn",
        confidence: "heuristic",
        file: file.relativePath,
        line: index + 1,
        message: "ExtResource has no statically readable path.",
        evidence: line.trim().slice(0, 160),
      });
      continue;
    }
    targets.add(pathMatch[1]);
    await checkReference(
      findings,
      root,
      file,
      index + 1,
      pathMatch[1],
      ruleId,
      label,
    );
  }
}

function inspectClassNames(file: TextFile, classes: Map<string, { file: string; line: number }>, findings: StaticFinding[]): void {
  const lines = maskGdscriptNonCode(file.content).codeMask.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const match = (lines[index] ?? "").match(/^\s*class_name\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
    const className = match?.[1];
    if (!className) continue;
    const previous = classes.get(className);
    if (previous) {
      findings.push({
        ruleId: "class_name.duplicate",
        status: "fail",
        confidence: "definite",
        file: file.relativePath,
        line: index + 1,
        message: `Duplicate global class_name "${className}".`,
        evidence: `First declared in ${previous.file}:${previous.line}`,
      });
    } else {
      classes.set(className, { file: file.relativePath, line: index + 1 });
    }
  }
}

async function pathExistsAsFile(root: string, path: string): Promise<"file" | "missing" | "unknown"> {
  try {
    const safePath = await resolveSafePath(root, path);
    return (await lstat(safePath)).isFile() ? "file" : "missing";
  } catch (error) {
    if (error instanceof GodoMasterError && error.code === "NOT_FOUND") return "missing";
    return "unknown";
  }
}

function createOutput(projectRoot: string, findings: StaticFinding[]): StaticAuditOutput {
  return {
    projectRoot,
    findings,
    summary: { pass: 0, fail: 0, warn: 0, info: 0 },
    pageSummary: { pass: 0, fail: 0, warn: 0, info: 0 },
    totalFindings: 0,
    returnedFindingCount: 0,
    resultFingerprint: "",
    resultTruncation: { characterLimitReached: false, pageSize: MAX_FINDINGS },
    omittedFindingCount: 0,
    omittedByStatus: { pass: 0, fail: 0, warn: 0, info: 0 },
    coverage: {
      filesScanned: 0,
      filesSkipped: 0,
      truncated: false,
      resultLimitReached: false,
    },
    stats: { filesScanned: 0, filesSkipped: 0, truncated: false },
    execution: {
      godotInvoked: false,
      testsRun: false,
      reason: "Static inspection only; no Godot process or project code was executed.",
    },
    limitations: [
      "Static parsing is GDScript-oriented and heuristic; it does not replace Godot import, parser, or runtime validation.",
      "C# scripts and assemblies are not covered by this static audit.",
      "Dynamic resource paths and paths outside the scanned project cannot be verified.",
      "Only text files within the configured file-count and file-size limits are inspected.",
    ],
  };
}

function serializedFindingSize(finding: StaticFinding): number {
  return JSON.stringify(finding).length;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function findingSortKey(finding: StaticFinding): number {
  return { fail: 0, warn: 1, info: 2, pass: 3 }[finding.status];
}

function normalizedFindingFile(file: string): string {
  return file.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

function matchesFilters(finding: StaticFinding, options: StaticAuditOptions): boolean {
  if (options.status && finding.status !== options.status) return false;
  if (options.ruleId && finding.ruleId !== options.ruleId) return false;
  if (options.confidence && finding.confidence !== options.confidence) return false;
  if (options.file && normalizedFindingFile(finding.file ?? "") !== normalizedFindingFile(options.file)) return false;
  if (options.includePasses === false && finding.status === "pass") return false;
  return true;
}

function countFindings(findings: StaticFinding[]): StaticAuditOutput["summary"] {
  const summary = { pass: 0, fail: 0, warn: 0, info: 0 };
  for (const finding of findings) summary[finding.status] += 1;
  return summary;
}

function finalizeOutput(
  output: StaticAuditOutput,
  options: StaticAuditOptions,
  scannedFiles: Map<string, string>,
  index: SkillIndex,
  engineVersion: string | undefined,
): StaticAuditOutput {
  const filtered = output.findings
    .filter((finding) => matchesFilters(finding, options))
    .sort((left, right) =>
      findingSortKey(left) - findingSortKey(right) ||
      compareText(normalizedFindingFile(left.file ?? ""), normalizedFindingFile(right.file ?? "")) ||
      (left.line ?? 0) - (right.line ?? 0) ||
      compareText(left.ruleId, right.ruleId) ||
      compareText(left.evidence ?? "", right.evidence ?? "") ||
      compareText(left.message, right.message),
    );
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const limit = Math.min(MAX_FINDINGS, Math.max(1, Math.floor(options.limit ?? MAX_FINDINGS)));
  const pageCandidates = filtered.slice(offset, offset + limit);
  const page: StaticFinding[] = [];
  const skippedOversized: StaticFinding[] = [];
  let findingChars = 0;
  let consumed = 0;
  let characterLimitReached = false;
  for (const finding of pageCandidates) {
    const size = serializedFindingSize(finding) + (page.length > 0 ? 1 : 0);
    if (size + 2 > MAX_FINDING_CHARS) {
      skippedOversized.push(finding);
      consumed += 1;
      characterLimitReached = true;
      continue;
    }
    if (page.length >= limit || findingChars + size + 2 > MAX_FINDING_CHARS) {
      characterLimitReached = true;
      break;
    }
    page.push(finding);
    findingChars += size;
    consumed += 1;
  }

  const omitted = [
    ...filtered.filter((_, findingIndex) => findingIndex < offset || findingIndex >= offset + consumed),
    ...skippedOversized,
  ];
  const filterIdentity = {
    status: options.status ?? null,
    ruleId: options.ruleId ?? null,
    file: options.file ? normalizedFindingFile(options.file) : null,
    confidence: options.confidence ?? null,
    includePasses: options.includePasses ?? true,
  };
  const fileIdentity = [...scannedFiles.entries()]
    .map(([path, contentHash]) => ({ path: normalizedFindingFile(path), contentHash }))
    .sort((left, right) => compareText(left.path, right.path));

  output.findings = page;
  output.summary = countFindings(filtered);
  output.pageSummary = countFindings(page);
  output.totalFindings = filtered.length;
  output.returnedFindingCount = page.length;
  const nextOffset = offset + consumed;
  if (nextOffset < filtered.length) output.nextOffset = nextOffset;
  output.resultFingerprint = sha256(JSON.stringify({
    files: fileIdentity,
    filter: filterIdentity,
    engineVersion: engineVersion ?? null,
    capabilities: index.capabilities,
    builtinVersionApis: BUILTIN_VERSION_APIS.map(({ api, minimumVersion }) => ({ api, minimumVersion })),
  }));
  output.resultTruncation = { characterLimitReached, pageSize: limit };
  output.omittedFindingCount = omitted.length;
  output.omittedByStatus = countFindings(omitted);
  output.coverage = {
    filesScanned: output.stats.filesScanned,
    filesSkipped: output.stats.filesSkipped,
    truncated: output.stats.truncated || characterLimitReached,
    resultLimitReached: characterLimitReached,
  };
  output.stats.truncated = output.stats.truncated || characterLimitReached;
  return output;
}

export async function inspectProjectStatic(
  projectRoot: string,
  index: SkillIndex,
  engineVersion?: string,
  options: StaticAuditOptions = {},
): Promise<StaticAuditOutput> {
  const output = createOutput(projectRoot, []);
  const findings = output.findings;
  const scannedFiles = new Map<string, string>();
  let safeRoot: string;
  try {
    safeRoot = await realpath(projectRoot);
  } catch {
    findings.push({
      ruleId: "project.root",
      status: "fail",
      confidence: "definite",
      message: "Project root does not exist or is not accessible.",
    });
    return finalizeOutput(output, options, scannedFiles, index, engineVersion);
  }

  const scanned = new Set<string>();
  const referencedResources = new Set<string>();
  const resourceGraph = new Map<string, Set<string>>();
  let projectConfig: TextFile | null = null;
  let projectSettings: ProjectSetting[] = [];
  let minimumEngineVersion: string | null = null;
  let renderer: string | null = null;
  const exactEngineVersion = engineVersion === undefined ? null : parseEngineVersion(engineVersion);
  if (engineVersion !== undefined && exactEngineVersion === null) {
    findings.push({
      ruleId: "version.engine_version.invalid",
      status: "warn",
      confidence: "definite",
      message: `Invalid engineVersion "${engineVersion}"; version-sensitive API compatibility was not inferred from project settings.`,
      evidence: engineVersion,
    });
  }

  async function readProjectFile(path: string, required: boolean): Promise<TextFile | null> {
    if (scanned.size >= MAX_FILES) return null;
    try {
      const record = await readTextFile(safeRoot, path, MAX_FILE_BYTES);
      if (scanned.has(record.path)) return null;
      scanned.add(record.path);
      scannedFiles.set(displayPath(safeRoot, record.path), record.sha256);
      output.stats.filesScanned += 1;
      return { path: record.path, content: record.content, contentHash: record.sha256, relativePath: displayPath(safeRoot, record.path) };
    } catch (error) {
      output.stats.filesSkipped += 1;
      if (required) {
        const normalized = error instanceof GodoMasterError ? error : null;
        const missing = normalized?.code === "NOT_FOUND";
        findings.push({
          ruleId: missing ? "project.godot.missing" : "project.godot",
          status: "fail",
          confidence: missing ? "definite" : "heuristic",
          file: path,
          message: missing
            ? "Required project.godot file is missing."
            : `project.godot could not be read as text: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
      return null;
    }
  }

  projectConfig = await readProjectFile("project.godot", true);
  if (projectConfig) {
    projectSettings = parseProjectConfig(projectConfig.content);
    const summary = summarizeProjectConfig(projectConfig.content);
    minimumEngineVersion = summary.minimumEngineVersion;
    renderer = summary.renderer;
    collectResourceReferences(projectConfig, referencedResources);
    const configVersion = findProjectSetting(projectSettings, "", "config_version");
    if (summary.configVersion === null) {
      findings.push({
        ruleId: "project.godot.config_version",
        status: "fail",
        confidence: "definite",
        file: projectConfig.relativePath,
        ...(configVersion ? { line: configVersion.line } : {}),
        message: "project.godot must declare a numeric config_version.",
      });
    } else if (summary.configVersion < 5) {
      findings.push({
        ruleId: "project.godot.config_version",
        status: "fail",
        confidence: "documented",
        file: projectConfig.relativePath,
        ...(configVersion ? { line: configVersion.line } : {}),
        message: `config_version ${summary.configVersion} is not valid for this Godot 4.x skill.`,
      });
    } else if (summary.configVersion > 5) {
      findings.push({
        ruleId: "project.godot.config_version",
        status: "warn",
        confidence: "documented",
        file: projectConfig.relativePath,
        ...(configVersion ? { line: configVersion.line } : {}),
        message: `config_version ${summary.configVersion} is outside the current Godot 4 skill scope, which supports config_version 5.`,
      });
    } else {
      findings.push({
        ruleId: "project.godot.config",
        status: "pass",
        confidence: "definite",
        file: projectConfig.relativePath,
        ...(configVersion ? { line: configVersion.line } : {}),
        message: "project.godot exists and declares the supported Godot 4 config_version 5.",
      });
    }
  }

  const mainScene = findProjectSetting(projectSettings, "application", "run/main_scene");
  if (!mainScene?.value) {
    findings.push({
      ruleId: "project.main_scene",
      status: "warn",
      confidence: "heuristic",
      file: "project.godot",
      message: "No application run/main_scene is configured.",
    });
  } else {
    findings.push({
      ruleId: "project.main_scene.configured",
      status: "info",
      confidence: "definite",
      file: "project.godot",
      line: mainScene.line,
      message: "Main scene is configured.",
      evidence: mainScene.value,
    });
    await checkReference(
      findings,
      safeRoot,
      { path: "", content: "", relativePath: "project.godot" },
      mainScene.line,
      mainScene.value,
      "project.main_scene",
      "Main scene",
    );
  }

  const autoloads = projectSettings.filter((setting) => setting.section === "autoload");
  if (autoloads.length === 0) {
    findings.push({
      ruleId: "project.autoload",
      status: "info",
      confidence: "definite",
      file: "project.godot",
      message: "No autoload singletons are configured.",
    });
  } else {
    findings.push({
      ruleId: "project.autoload.configured",
      status: "info",
      confidence: "definite",
      file: "project.godot",
      message: `${autoloads.length} autoload singleton(s) configured.`,
    });
    for (const autoload of autoloads) {
      const reference = autoload.value.replace(/^\*/, "");
      await checkReference(
        findings,
        safeRoot,
        { path: "", content: "", relativePath: "project.godot" },
        autoload.line,
        reference,
        "project.autoload",
        `Autoload ${autoload.key}`,
      );
    }
  }

  const gitignore = await readProjectFile(".gitignore", false);
  if (!gitignore) {
    const exists = await pathExistsAsFile(safeRoot, ".gitignore");
    findings.push({
      ruleId: "project.gitignore",
      status: "warn",
      confidence: exists === "missing" ? "definite" : "heuristic",
      file: ".gitignore",
      message: exists === "file"
        ? ".gitignore exists but could not be inspected within the scan limits."
        : exists === "unknown"
          ? ".gitignore could not be inspected because the path is inaccessible; presence is unknown."
          : ".gitignore is missing; generated Godot files may be committed accidentally.",
    });
  } else {
    const patterns = new Set(
      gitignore.content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#")),
    );
    const missing: string[] = [];
    if (!Array.from(patterns).some(coversGodotDirectory)) missing.push(".godot/");
    if (!patterns.has("*.import")) missing.push("*.import");
    if (!patterns.has("export_presets.cfg")) missing.push("export_presets.cfg");
    findings.push({
      ruleId: "project.gitignore",
      status: missing.length === 0 ? "pass" : "warn",
      confidence: "documented",
      file: gitignore.relativePath,
      message:
        missing.length === 0
          ? ".gitignore covers generated Godot files."
          : `.gitignore is missing recommended entries: ${missing.join(", ")}.`,
    });
  }

  const exportPresets = await readProjectFile("export_presets.cfg", false);
  if (!exportPresets) {
    const exists = await pathExistsAsFile(safeRoot, "export_presets.cfg");
    findings.push({
      ruleId: "project.export_presets",
      status: exists === "missing" ? "info" : "warn",
      confidence: exists === "unknown" ? "heuristic" : "definite",
      file: "export_presets.cfg",
      message: exists === "file"
        ? "export_presets.cfg exists but could not be inspected within the scan limits."
        : exists === "unknown"
          ? "export_presets.cfg could not be inspected because the path is inaccessible; presence is unknown."
          : "No export_presets.cfg found; export validation is not available.",
    });
  } else {
    const presetSections = new Set(
      Array.from(exportPresets.content.matchAll(/^\s*\[(preset\.[^\]]+)\]\s*$/gm), (match) => match[1] ?? ""),
    );
    findings.push({
      ruleId: "project.export_presets",
      status: presetSections.size > 0 ? "pass" : "warn",
      confidence: "definite",
      file: exportPresets.relativePath,
      message:
        presetSections.size > 0
          ? `${presetSections.size} export preset(s) found.`
          : "export_presets.cfg contains no [preset.*] sections.",
    });
  }

  let walkTruncated = false;
  try {
    const walked = await walkTextFiles(safeRoot, { maxFiles: MAX_FILES, extensions: SCAN_EXTENSIONS });
    walkTruncated = walked.truncated;
    output.stats.filesSkipped += walked.skipped;
    const classes = new Map<string, { file: string; line: number }>();
    const versionApis = [...BUILTIN_VERSION_APIS, ...capabilityApis(index)];
    const fogShaders: { file: TextFile; line: number }[] = [];

    for (const path of walked.files) {
      if (scanned.has(path)) continue;
      if (scanned.size >= MAX_FILES) {
        walkTruncated = true;
        break;
      }
      const file = await readProjectFile(displayPath(safeRoot, path), false);
      if (!file) continue;
      collectResourceReferences(file, referencedResources);
      const extension = extname(file.path).toLowerCase();
      if (extension === ".gd") {
        await inspectGdscript(safeRoot, file, findings, resourceGraph);
        inspectClassNames(file, classes, findings);
        const code = maskGdscriptNonCode(file.content).codeMask;
        for (const api of versionApis) {
          const match = code.match(api.pattern);
          if (!match || match.index === undefined) continue;
          const compatible = exactEngineVersion !== null && versionSupports(exactEngineVersion.label, api.minimumVersion) === true;
          const unknownVersionMessage = `${api.api} requires Godot ${api.minimumVersion}+; an exact engineVersion was not supplied${engineVersion !== undefined ? " or was invalid" : ""}.${
            minimumEngineVersion
              ? ` application/config/features=${minimumEngineVersion} is only the project minimum/target version and was not used as the engine version.`
              : ""
          }`;
          findings.push({
            ruleId: "version.sensitive_api",
            status: exactEngineVersion === null ? "info" : compatible ? "pass" : "fail",
            confidence: api.source === "index" ? "documented" : "heuristic",
            file: file.relativePath,
            line: lineAt(code, match.index),
            message: exactEngineVersion === null
              ? unknownVersionMessage
              : compatible
                ? `${api.api} is supported by Godot ${exactEngineVersion.label}.`
                : `${api.api} requires Godot ${api.minimumVersion}+ but the project engine is ${exactEngineVersion.label}.`,
            evidence: api.source === "index" ? `Capability source line ${api.sourceLine ?? "unknown"}` : match[0],
          });
        }
      } else if (extension === ".tscn") {
        await inspectTscn(safeRoot, file, findings, resourceGraph);
      } else if (extension === ".tres") {
        await inspectTscn(safeRoot, file, findings, resourceGraph, "resource.ext_resource", "External resource");
      } else if (extension === ".gdshader" || extension === ".shader") {
        const match = maskShaderNonCode(file.content).match(/^\s*shader_type\s+fog\s*;/m);
        if (match && match.index !== undefined) {
          fogShaders.push({ file, line: lineAt(file.content, match.index) });
        }
      }
    }

    const reachableResources = new Set<string>();
    const pendingResources: string[] = [];
    if (mainScene?.value) pendingResources.push(mainScene.value);
    for (const autoload of autoloads) pendingResources.push(autoload.value.replace(/^\*/, ""));
    while (pendingResources.length > 0) {
      const current = pendingResources.pop();
      if (!current || reachableResources.has(current)) continue;
      reachableResources.add(current);
      for (const target of resourceGraph.get(current) ?? []) pendingResources.push(target);
    }

    for (const fogShader of fogShaders) {
      const shaderResource = `res://${fogShader.file.relativePath}`;
      const referenced = referencedResources.has(shaderResource);
      const reachable = reachableResources.has(shaderResource);
      const finding: StaticFinding = {
        ruleId: "renderer.shader_fog",
        status: "info",
        confidence: "heuristic",
        file: fogShader.file.relativePath,
        line: fogShader.line,
        message: "Fog shader found, but no static resource reference proves it is used; renderer compatibility was not enforced.",
        evidence: `rendering_method=${renderer ?? "unknown"}`,
      };
      if (referenced && !reachable) {
        finding.status = "warn";
        finding.message = "Fog shader is referenced, but reachability from the main scene or autoloads was not proven; renderer compatibility was not enforced.";
      } else if (reachable && renderer === "forward_plus") {
        finding.status = "pass";
        finding.confidence = "documented";
        finding.message = "Reachable custom fog shader is compatible with the Forward+ renderer.";
      } else if (reachable && (renderer === "mobile" || renderer === "gl_compatibility")) {
        finding.status = "fail";
        finding.confidence = "documented";
        finding.message = `shader_type fog requires Forward+, but the project renderer is ${renderer}.`;
      } else if (reachable) {
        finding.status = "warn";
        finding.message = "Fog shader is reachable, but renderer/rendering_method is missing or unrecognized; Forward+ compatibility cannot be verified.";
      }
      findings.push(finding);
    }

    if (walkTruncated) {
      findings.push({
        ruleId: "audit.file_limit",
        status: "warn",
        confidence: "definite",
        message: `Static audit reached the ${MAX_FILES}-file limit; remaining files were not inspected.`,
      });
    }
    output.stats.truncated = walkTruncated;
  } catch (error) {
    output.stats.filesSkipped += 1;
    findings.push({
      ruleId: "audit.scan",
      status: "warn",
      confidence: "definite",
      message: `Project scan was incomplete: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  return finalizeOutput(output, options, scannedFiles, index, engineVersion);
}
