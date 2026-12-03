import { lstat, realpath } from "node:fs/promises";
import { extname } from "node:path";
import {
  findProjectSetting,
  parseProjectConfig,
  summarizeProjectConfig,
  type ProjectSetting,
} from "./index/project-config.js";
import { displayPath, readTextFile, resolveSafePath, walkTextFiles } from "./lib/safe-fs.js";
import type { SkillIndex, StaticAuditOutput, StaticFinding } from "./types.js";

const MAX_FILES = 2_000;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_FINDINGS = 500;
const MAX_FINDING_CHARS = 24_000;
const SCAN_EXTENSIONS = new Set(["godot", "gd", "tscn", "tres", "gdshader", "shader", "cfg", "gitignore"]);
const RESOURCE_REFERENCE_EXTENSIONS = new Set([".gd", ".tscn", ".tres", ".godot", ".cfg", ".gdshader", ".shader"]);

interface TextFile {
  path: string;
  content: string;
  relativePath: string;
}

interface Version {
  major: number;
  minor: number;
  patch: number;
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

function parseVersion(value: string | undefined): Version | null {
  if (!value) return null;
  const match = value.match(/(?:^|[^\d])(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] ?? 0),
  };
}

function compareVersions(left: Version, right: Version): number {
  return left.major - right.major || left.minor - right.minor || left.patch - right.patch;
}

function parseEngineVersion(value: string): { version: Version; label: string } | null {
  const label = value.trim();
  const match = label.match(/^(\d+)\.(\d+)(?:\.(\d+))?(?:[.-][A-Za-z0-9][A-Za-z0-9._-]*)?$/);
  if (!match) return null;
  return {
    version: {
      major: Number(match[1]),
      minor: Number(match[2]),
      patch: Number(match[3] ?? 0),
    },
    label,
  };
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
    if (!capability.minimumVersion || !parseVersion(capability.minimumVersion)) continue;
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
): Promise<"file" | "missing" | "unsafe" | "other"> {
  try {
    const safePath = await resolveSafePath(root, reference.slice("res://".length));
    const stats = await lstat(safePath);
    return stats.isFile() ? "file" : "other";
  } catch (error) {
    return error instanceof Error && /Blocked|escapes/.test(error.message) ? "unsafe" : "missing";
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
): Promise<void> {
  const { callsSource, codeMask } = maskGdscriptNonCode(file.content);
  const calls = /(?<![A-Za-z0-9_.])(?:preload|load)\s*\(/g;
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
}

async function inspectTscn(root: string, file: TextFile, findings: StaticFinding[]): Promise<void> {
  const lines = file.content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!/^\s*\[ext_resource\b/.test(line)) continue;
    const pathMatch = line.match(/\bpath\s*=\s*["']([^"']+)["']/);
    if (!pathMatch?.[1]) {
      findings.push({
        ruleId: "scene.ext_resource.path",
        status: "warn",
        confidence: "heuristic",
        file: file.relativePath,
        line: index + 1,
        message: "ExtResource has no statically readable path.",
        evidence: line.trim().slice(0, 160),
      });
      continue;
    }
    await checkReference(
      findings,
      root,
      file,
      index + 1,
      pathMatch[1],
      "scene.ext_resource",
      "ExtResource",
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

async function pathExistsAsFile(root: string, path: string): Promise<boolean> {
  try {
    const safePath = await resolveSafePath(root, path);
    return (await lstat(safePath)).isFile();
  } catch {
    return false;
  }
}

function createOutput(projectRoot: string, findings: StaticFinding[]): StaticAuditOutput {
  return {
    projectRoot,
    findings,
    summary: { pass: 0, fail: 0, warn: 0, info: 0 },
    omittedFindingCount: 0,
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

function resultLimitWarning(retainedCount: number): StaticFinding {
  return {
    ruleId: "audit.result_limit",
    status: "warn",
    confidence: "definite",
    message: `Static audit output was limited to ${retainedCount} findings; additional findings were omitted.`,
  };
}

function finalizeOutput(output: StaticAuditOutput): StaticAuditOutput {
  const allFindings = output.findings;
  const limitedFindings: StaticFinding[] = [];
  let findingChars = 0;

  for (const finding of allFindings) {
    const size = serializedFindingSize(finding) + (limitedFindings.length > 0 ? 1 : 0);
    if (
      limitedFindings.length >= MAX_FINDINGS ||
      findingChars + size + 2 > MAX_FINDING_CHARS
    ) {
      break;
    }
    limitedFindings.push(finding);
    findingChars += size;
  }

  const resultLimitReached = limitedFindings.length < allFindings.length;
  if (resultLimitReached) {
    let warning = resultLimitWarning(limitedFindings.length);
    while (
      limitedFindings.length > 0 &&
      (limitedFindings.length >= MAX_FINDINGS ||
        findingChars + 1 + serializedFindingSize(warning) + 2 > MAX_FINDING_CHARS)
    ) {
      const removed = limitedFindings.pop();
      if (!removed) break;
      findingChars -= serializedFindingSize(removed) + (limitedFindings.length > 0 ? 1 : 0);
      warning = resultLimitWarning(limitedFindings.length);
    }
    limitedFindings.push(warning);
    output.stats.truncated = true;
  }

  output.findings = limitedFindings;
  output.omittedFindingCount = allFindings.length - limitedFindings.length + (resultLimitReached ? 1 : 0);
  output.summary = { pass: 0, fail: 0, warn: 0, info: 0 };
  for (const finding of limitedFindings) {
    output.summary[finding.status] += 1;
  }
  output.coverage = {
    filesScanned: output.stats.filesScanned,
    filesSkipped: output.stats.filesSkipped,
    truncated: output.stats.truncated,
    resultLimitReached,
  };
  return output;
}

export async function inspectProjectStatic(
  projectRoot: string,
  index: SkillIndex,
  engineVersion?: string,
): Promise<StaticAuditOutput> {
  const output = createOutput(projectRoot, []);
  const findings = output.findings;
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
    return finalizeOutput(output);
  }

  const scanned = new Set<string>();
  const referencedResources = new Set<string>();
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
      output.stats.filesScanned += 1;
      return { path: record.path, content: record.content, relativePath: displayPath(safeRoot, record.path) };
    } catch (error) {
      output.stats.filesSkipped += 1;
      if (required) {
        findings.push({
          ruleId: "project.godot",
          status: "fail",
          confidence: "definite",
          file: path,
          message: `project.godot could not be read as text: ${error instanceof Error ? error.message : String(error)}`,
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
  } else if (!(await pathExistsAsFile(safeRoot, "project.godot"))) {
    findings.push({
      ruleId: "project.godot.missing",
      status: "fail",
      confidence: "definite",
      file: "project.godot",
      message: "Required project.godot file is missing.",
    });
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
    if (await pathExistsAsFile(safeRoot, ".gitignore")) {
      findings.push({
        ruleId: "project.gitignore",
        status: "warn",
        confidence: "definite",
        file: ".gitignore",
        message: ".gitignore exists but could not be inspected within the scan limits.",
      });
    } else {
      findings.push({
        ruleId: "project.gitignore.missing",
        status: "warn",
        confidence: "definite",
        file: ".gitignore",
        message: ".gitignore is missing; generated Godot files may be committed accidentally.",
      });
    }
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
      status: exists ? "warn" : "info",
      confidence: "definite",
      file: "export_presets.cfg",
      message: exists
        ? "export_presets.cfg exists but could not be inspected within the scan limits."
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
        await inspectGdscript(safeRoot, file, findings);
        inspectClassNames(file, classes, findings);
        const code = maskGdscriptNonCode(file.content).codeMask;
        for (const api of versionApis) {
          const match = code.match(api.pattern);
          if (!match || match.index === undefined) continue;
          const minimum = parseVersion(api.minimumVersion);
          const compatible = minimum !== null
            && exactEngineVersion !== null
            && compareVersions(exactEngineVersion.version, minimum) >= 0;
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
        await inspectTscn(safeRoot, file, findings);
      } else if (extension === ".gdshader" || extension === ".shader") {
        const match = maskShaderNonCode(file.content).match(/^\s*shader_type\s+fog\s*;/m);
        if (match && match.index !== undefined) {
          fogShaders.push({ file, line: lineAt(file.content, match.index) });
        }
      }
    }

    for (const fogShader of fogShaders) {
      const referenced = referencedResources.has(`res://${fogShader.file.relativePath}`);
      const finding: StaticFinding = {
        ruleId: "renderer.shader_fog",
        status: "info",
        confidence: "heuristic",
        file: fogShader.file.relativePath,
        line: fogShader.line,
        message: "Fog shader found, but no static resource reference proves it is used; renderer compatibility was not enforced.",
        evidence: `rendering_method=${renderer ?? "unknown"}`,
      };
      if (referenced && renderer === "forward_plus") {
        finding.status = "pass";
        finding.confidence = "documented";
        finding.message = "Custom fog shader is compatible with the Forward+ renderer.";
      } else if (referenced && (renderer === "mobile" || renderer === "gl_compatibility")) {
        finding.status = "fail";
        finding.confidence = "documented";
        finding.message = `shader_type fog requires Forward+, but the project renderer is ${renderer}.`;
      } else if (referenced) {
        finding.status = "warn";
        finding.message = "Fog shader is referenced, but renderer/rendering_method is missing or unrecognized; Forward+ compatibility cannot be verified.";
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

  return finalizeOutput(output);
}
