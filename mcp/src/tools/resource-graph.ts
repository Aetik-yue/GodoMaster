import { lstat, realpath } from "node:fs/promises";
import { extname } from "node:path";
import { GodoMasterError } from "../errors.js";
import { findProjectSetting, parseProjectConfig } from "../index/project-config.js";
import { displayPath, readTextFile, resolveSafePath, walkTextFiles } from "../lib/safe-fs.js";

const MAX_GRAPH_FILES = 2_000;
const MAX_GRAPH_NODES = 2_000;
const MAX_GRAPH_EDGES = 10_000;

export type ResourceGraphNodeKind = "config" | "scene" | "resource" | "script" | "shader" | "missing" | "other";
export type ResourceGraphEdgeKind = "main_scene" | "autoload" | "ext_resource" | "preload" | "load" | "export_file";

export interface ResourceGraphInput {
  maxNodes?: number | undefined;
  maxEdges?: number | undefined;
}

export interface ResourceGraphOutput {
  projectRoot: string;
  roots: Array<{ path: string; kind: "main_scene" | "autoload" }>;
  nodes: Array<{ path: string; kind: ResourceGraphNodeKind; exists: boolean }>;
  edges: Array<{
    from: string;
    to: string;
    kind: ResourceGraphEdgeKind;
    file: string;
    line: number;
    exists: boolean;
  }>;
  missing: Array<{ path: string; referencedBy: Array<{ file: string; line: number; kind: ResourceGraphEdgeKind }> }>;
  cycles: string[][];
  stats: {
    filesScanned: number;
    nodeCount: number;
    edgeCount: number;
    missingCount: number;
    cycleCount: number;
    truncated: boolean;
  };
  warnings: string[];
  limitations: string[];
}

function resourceKind(path: string): ResourceGraphNodeKind {
  const extension = extname(path).toLowerCase();
  if (extension === ".godot") return "config";
  if (extension === ".tscn") return "scene";
  if (extension === ".tres") return "resource";
  if (extension === ".gd") return "script";
  if (extension === ".gdshader" || extension === ".shader") return "shader";
  return "other";
}

function normalizeResourcePath(path: string): string {
  return path.startsWith("res://") ? path.slice("res://".length) : path;
}

function resourceName(relativePath: string): string {
  return `res://${relativePath.replace(/\\/g, "/")}`;
}

function maskGdscript(content: string): string[] {
  const lines = content.split(/\r?\n/);
  return lines.map((line) => {
    let quote = "";
    let escaped = false;
    let result = "";
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index] ?? "";
      if (quote) {
        result += character;
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === quote) {
          quote = "";
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quote = character;
        result += character;
        continue;
      }
      if (character === "#") break;
      result += character;
    }
    return result;
  });
}

interface PendingEdge {
  from: string;
  to: string;
  kind: ResourceGraphEdgeKind;
  file: string;
  line: number;
}

function extractEdges(file: string, content: string): PendingEdge[] {
  const relative = normalizeResourcePath(file);
  const source = resourceName(relative);
  const extension = extname(relative).toLowerCase();
  const edges: PendingEdge[] = [];
  if (extension === ".tscn" || extension === ".tres") {
    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!/^\s*\[ext_resource\b/.test(line)) continue;
      const match = line.match(/\bpath\s*=\s*["']([^"']+)["']/);
      if (match?.[1]) {
        edges.push({ from: source, to: match[1], kind: "ext_resource", file: relative, line: index + 1 });
      }
    }
  } else if (extension === ".gd") {
    const lines = maskGdscript(content);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      for (const match of line.matchAll(/\b(?:preload|load|ResourceLoader\s*\.\s*load)\s*\(\s*["'](res:\/\/[^"']+)["']/g)) {
        const target = match[1];
        if (!target) continue;
        const kind: ResourceGraphEdgeKind = match[0].includes("ResourceLoader") || match[0].includes("load(")
          ? "load"
          : "preload";
        edges.push({ from: source, to: target, kind: match[0].includes("preload") ? "preload" : kind, file: relative, line: index + 1 });
      }
      for (const match of line.matchAll(/@export_file(?:_var)?\s*\(\s*["'](res:\/\/[^"']+)["']/g)) {
        if (match[1]) edges.push({ from: source, to: match[1], kind: "export_file", file: relative, line: index + 1 });
      }
    }
  }
  return edges;
}

function findCycles(nodes: Set<string>, adjacency: Map<string, Set<string>>, limit: number): string[][] {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const visit = (node: string): void => {
    if (cycles.length >= limit) return;
    state.set(node, "visiting");
    stack.push(node);
    for (const target of adjacency.get(node) ?? []) {
      if (cycles.length >= limit) break;
      const targetState = state.get(target);
      if (targetState === "visiting") {
        const start = stack.indexOf(target);
        if (start >= 0) {
          const cycle = [...stack.slice(start), target];
          const identity = cycle.slice(0, -1).slice().sort().join("|");
          if (!seen.has(identity)) {
            seen.add(identity);
            cycles.push(cycle);
          }
        }
      } else if (!targetState) {
        visit(target);
      }
    }
    stack.pop();
    state.set(node, "done");
  };
  for (const node of nodes) {
    if (!state.has(node)) visit(node);
  }
  return cycles;
}

export async function inspectResourceGraph(
  projectRoot: string,
  input: ResourceGraphInput = {},
): Promise<ResourceGraphOutput> {
  const safeRoot = await realpath(projectRoot);
  const maxNodes = Math.min(MAX_GRAPH_NODES, Math.max(1, Math.floor(input.maxNodes ?? 500)));
  const maxEdges = Math.min(MAX_GRAPH_EDGES, Math.max(1, Math.floor(input.maxEdges ?? 2_000)));
  const nodes = new Map<string, { path: string; kind: ResourceGraphNodeKind; exists: boolean }>();
  const edges: ResourceGraphOutput["edges"] = [];
  const missing = new Map<string, Array<{ file: string; line: number; kind: ResourceGraphEdgeKind }>>();
  const roots: ResourceGraphOutput["roots"] = [];
  const warnings: string[] = [];
  let truncated = false;
  let filesScanned = 0;

  const addNode = (path: string, exists: boolean, kind?: ResourceGraphNodeKind): void => {
    if (nodes.size >= maxNodes && !nodes.has(path)) {
      truncated = true;
      return;
    }
    if (!nodes.has(path)) nodes.set(path, { path, kind: kind ?? (exists ? resourceKind(path) : "missing"), exists });
    else if (exists) {
      const current = nodes.get(path);
      if (current) {
        current.exists = true;
        if (current.kind === "missing") current.kind = resourceKind(path);
      }
    }
  };

  const addEdge = (edge: PendingEdge, exists: boolean): void => {
    if (edges.length >= maxEdges) {
      truncated = true;
      return;
    }
    addNode(edge.from, true);
    addNode(edge.to, exists);
    edges.push({ ...edge, exists });
    if (!exists) {
      const references = missing.get(edge.to) ?? [];
      references.push({ file: edge.file, line: edge.line, kind: edge.kind });
      missing.set(edge.to, references);
    }
  };

  const projectRecord = await readTextFile(safeRoot, "project.godot", 1024 * 1024);
  filesScanned += 1;
  addNode("res://project.godot", true, "config");
  const settings = parseProjectConfig(projectRecord.content);
  const mainScene = findProjectSetting(settings, "application", "run/main_scene");
  if (mainScene?.value) {
    roots.push({ path: mainScene.value, kind: "main_scene" });
    addEdge({
      from: "res://project.godot",
      to: mainScene.value,
      kind: "main_scene",
      file: displayPath(safeRoot, projectRecord.path),
      line: mainScene.line,
    }, await existsResource(safeRoot, mainScene.value));
  }
  for (const setting of settings.filter((item) => item.section === "autoload")) {
    const reference = setting.value.replace(/^\*/, "");
    if (!reference.startsWith("res://")) {
      warnings.push(`Autoload ${setting.key} uses a non-res:// path and was not resolved.`);
      continue;
    }
    roots.push({ path: reference, kind: "autoload" });
    addEdge({
      from: "res://project.godot",
      to: reference,
      kind: "autoload",
      file: displayPath(safeRoot, projectRecord.path),
      line: setting.line,
    }, await existsResource(safeRoot, reference));
  }

  const walked = await walkTextFiles(safeRoot, {
    maxFiles: MAX_GRAPH_FILES,
    extensions: new Set(["tscn", "tres", "gd", "gdshader", "shader", "godot"]),
  });
  if (walked.truncated) truncated = true;
  for (const path of walked.files) {
    const relative = displayPath(safeRoot, path);
    if (relative === "project.godot") continue;
    let record;
    try {
      record = await readTextFile(safeRoot, relative, 1024 * 1024);
    } catch (error) {
      warnings.push(`Skipped ${relative}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    filesScanned += 1;
    const source = resourceName(relative);
    addNode(source, true);
    for (const edge of extractEdges(relative, record.content)) {
      addEdge(edge, await existsResource(safeRoot, edge.to));
    }
  }

  const adjacency = new Map<string, Set<string>>();
  for (const edge of edges) {
    const targets = adjacency.get(edge.from) ?? new Set<string>();
    targets.add(edge.to);
    adjacency.set(edge.from, targets);
  }
  const cycles = findCycles(new Set(nodes.keys()), adjacency, 20);
  const missingList = [...missing.entries()]
    .map(([path, referencedBy]) => ({ path, referencedBy }))
    .sort((left, right) => left.path.localeCompare(right.path));
  if (missingList.length > 0) {
    warnings.push(`${missingList.length} referenced resource path(s) were not found.`);
  }

  return {
    projectRoot: safeRoot,
    roots,
    nodes: [...nodes.values()].sort((left, right) => left.path.localeCompare(right.path)),
    edges,
    missing: missingList,
    cycles,
    stats: {
      filesScanned,
      nodeCount: nodes.size,
      edgeCount: edges.length,
      missingCount: missingList.length,
      cycleCount: cycles.length,
      truncated: truncated || walked.truncated,
    },
    warnings,
    limitations: [
      "The graph is built from statically readable ext_resource and GDScript preload/load literals.",
      "Dynamic paths, computed paths, imported binary resources, and C# scripts are not fully modeled.",
      "A complete graph does not prove Godot import, parse, runtime, test, or export success.",
    ],
  };
}

async function existsResource(root: string, reference: string): Promise<boolean> {
  if (!reference.startsWith("res://")) return false;
  try {
    const safePath = await resolveSafePath(root, reference.slice("res://".length));
    return (await lstat(safePath)).isFile();
  } catch (error) {
    if (error instanceof GodoMasterError && error.code === "NOT_FOUND") return false;
    return false;
  }
}
