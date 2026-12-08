import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { GodoMasterError } from "../errors.js";
import { readTextFile } from "../lib/safe-fs.js";
import { planFileSet, type WriteFileSpec } from "../lib/safe-write.js";

const PLUGIN_PATH = "addons/godomaster_editor/plugin.cfg";
const ADDON_ROOT = fileURLToPath(new URL("../../editor-addon/godomaster_editor/", import.meta.url));

export interface InstallEditorBridgeInput {
  overwrite?: boolean | undefined;
  dryRun?: boolean | undefined;
}

export interface InstallEditorBridgeOutput {
  projectRoot: string;
  applied: boolean;
  dryRun: boolean;
  pluginPath: string;
  files: Array<{
    path: string;
    action: "create" | "overwrite" | "unchanged";
    bytes: number;
    sha256: string;
    previousSha256: string | null;
  }>;
  totalBytes: number;
  nextSteps: string[];
  warnings: string[];
}

function enableEditorPlugin(content: string): string {
  const pluginPath = `res://${PLUGIN_PATH}`;
  if (content.includes(pluginPath)) return content;
  const lines = content.split(/\r?\n/);
  const sectionIndex = lines.findIndex((line) => line.trim() === "[editor_plugins]");
  if (sectionIndex < 0) {
    lines.push("", "[editor_plugins]", `enabled=PackedStringArray("${pluginPath}")`);
    return lines.join("\n");
  }
  let enabledIndex = -1;
  for (let index = sectionIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (/^\s*\[.+\]\s*$/.test(line)) break;
    if (/^\s*enabled\s*=/.test(line)) {
      enabledIndex = index;
      break;
    }
  }
  if (enabledIndex >= 0) {
    const line = lines[enabledIndex] ?? "";
    if (/PackedStringArray\(/.test(line)) {
      lines[enabledIndex] = line.replace(/\)\s*$/, `, "${pluginPath}")`);
    } else {
      lines[enabledIndex] = `enabled=PackedStringArray("${pluginPath}")`;
    }
  } else {
    lines.splice(sectionIndex + 1, 0, `enabled=PackedStringArray("${pluginPath}")`);
  }
  return lines.join("\n");
}

export async function installEditorBridge(
  projectRoot: string,
  input: InstallEditorBridgeInput,
  writesEnabled: boolean,
): Promise<InstallEditorBridgeOutput> {
  if (!writesEnabled) {
    throw new GodoMasterError("Project writes are disabled. Set GODOMASTER_ENABLE_WRITES=1.", { code: "WRITES_DISABLED" });
  }
  const [pluginConfig, pluginScript] = await Promise.all([
    readFile(`${ADDON_ROOT}plugin.cfg`, "utf8"),
    readFile(`${ADDON_ROOT}plugin.gd`, "utf8"),
  ]);
  const project = await readTextFile(projectRoot, "project.godot", 1024 * 1024);
  const files: WriteFileSpec[] = [
    { path: "addons/godomaster_editor/plugin.cfg", content: pluginConfig },
    { path: "addons/godomaster_editor/plugin.gd", content: pluginScript },
    {
      path: "project.godot",
      content: enableEditorPlugin(project.content),
      expectedSha256: project.sha256,
    },
  ];
  const checked: WriteFileSpec[] = [];
  for (const file of files) {
    if (file.path === "project.godot") {
      checked.push(file);
      continue;
    }
    try {
      const existing = await readTextFile(projectRoot, file.path, 1024 * 1024);
      if (input.overwrite !== true) {
        throw new GodoMasterError(`Editor bridge file already exists: ${file.path}. Set overwrite=true to replace it.`, {
          code: "WRITE_CONFLICT",
          details: { currentSha256: existing.sha256 },
        });
      }
      checked.push({ ...file, expectedSha256: existing.sha256 });
    } catch (error) {
      if (error instanceof GodoMasterError && error.code === "NOT_FOUND") {
        checked.push(file);
      } else {
        throw error;
      }
    }
  }
  const result = await planFileSet(projectRoot, checked, input.dryRun === true);
  return {
    projectRoot: result.root,
    applied: input.dryRun !== true,
    dryRun: result.dryRun,
    pluginPath: `res://${PLUGIN_PATH}`,
    files: result.files,
    totalBytes: result.totalBytes,
    nextSteps: [
      "Restart the Godot editor after the plugin is enabled.",
      "Set GODOMASTER_ENABLE_EDITOR_BRIDGE=1 in the MCP server environment.",
      "Set the same GODOMASTER_EDITOR_BRIDGE_PORT and optional token in both the editor and MCP environments.",
    ],
    warnings: [
      "The editor bridge listens on loopback only and uses newline-delimited JSON requests.",
      "The addon is a project file; review it before enabling it in an existing project.",
    ],
  };
}
