import { realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { GodoMasterError } from "./errors.js";

export interface ServerConfig {
  skillRoot: string;
  projectRoot: string | null;
  allowProjectRootOverride: boolean;
  allowUnconfiguredProjectRoot: boolean;
  writesEnabled: boolean;
  processLaunchEnabled: boolean;
  engineExecutionEnabled: boolean;
  editorBridgeEnabled: boolean;
  editorBridgeHost: string;
  editorBridgePort: number;
  editorBridgeToken: string | null;
  godotPath: string | null;
}

function existingDirectory(path: string, label: string): string {
  if (!isAbsolute(path)) throw new Error(`${label} must be an absolute path.`);
  try {
    const resolved = realpathSync(path);
    if (!statSync(resolved).isDirectory()) throw new Error(`${label} is not a directory.`);
    return resolved;
  } catch (error) {
    if (error instanceof Error && error.message.includes(label)) throw error;
    throw new Error(`${label} does not exist or is not accessible: ${path}`);
  }
}

function existingFile(path: string, label: string): string {
  if (!isAbsolute(path)) throw new Error(`${label} must be an absolute path.`);
  try {
    const resolved = realpathSync(path);
    if (!statSync(resolved).isFile()) throw new Error(`${label} is not a file.`);
    return resolved;
  } catch (error) {
    if (error instanceof Error && error.message.includes(label)) throw error;
    throw new Error(`${label} does not exist or is not accessible: ${path}`);
  }
}

export function resolveConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const pluginRoot = env.CLAUDE_PLUGIN_ROOT;
  const defaultSkillRoot = pluginRoot
    ? resolve(pluginRoot, ".claude", "skills", "godomaster")
    : fileURLToPath(new URL("../../.claude/skills/godomaster", import.meta.url));

  const configuredSkillRoot = env.GODOMASTER_SKILL_ROOT ?? defaultSkillRoot;
  const skillRoot = existingDirectory(configuredSkillRoot, "GodoMaster skill root");

  const configuredProjectRoot = env.GODOMASTER_PROJECT_ROOT ?? env.CLAUDE_PROJECT_DIR;
  if (configuredProjectRoot) assertSafeProjectRootInput(configuredProjectRoot);
  const projectRoot = configuredProjectRoot
    ? existingDirectory(configuredProjectRoot, "GodoMaster project root")
    : null;
  if (projectRoot) {
    if (isWindowsNamespacePath(projectRoot)) {
      throw new GodoMasterError("UNC and Windows device namespace project roots are not allowed.", { code: "PATH_FORBIDDEN" });
    }
    assertAllowedProjectRoot(projectRoot);
  }
  const configuredGodotPath = env.GODOMASTER_GODOT_PATH;
  const godotPath = configuredGodotPath
    ? existingFile(configuredGodotPath, "GodoMaster Godot path")
    : null;
  const writesEnabled = env.GODOMASTER_ENABLE_WRITES === "1";
  const processLaunchEnabled = env.GODOMASTER_ENABLE_PROCESS_LAUNCH === "1";
  const engineExecutionEnabled = env.GODOMASTER_ENABLE_ENGINE_EXECUTION === "1";
  const editorBridgeEnabled = env.GODOMASTER_ENABLE_EDITOR_BRIDGE === "1";
  const editorBridgeHost = env.GODOMASTER_EDITOR_BRIDGE_HOST?.trim() || "127.0.0.1";
  if (!["127.0.0.1", "localhost"].includes(editorBridgeHost)) {
    throw new GodoMasterError("GODOMASTER_EDITOR_BRIDGE_HOST must be a loopback host.", { code: "INVALID_INPUT" });
  }
  const rawEditorBridgePort = env.GODOMASTER_EDITOR_BRIDGE_PORT?.trim();
  const editorBridgePort = rawEditorBridgePort ? Number(rawEditorBridgePort) : 9876;
  if (!Number.isInteger(editorBridgePort) || editorBridgePort < 1 || editorBridgePort > 65_535) {
    throw new GodoMasterError("GODOMASTER_EDITOR_BRIDGE_PORT must be an integer from 1 to 65535.", { code: "INVALID_INPUT" });
  }
  const editorBridgeToken = env.GODOMASTER_EDITOR_BRIDGE_TOKEN?.trim() || null;
  if ((writesEnabled || processLaunchEnabled || engineExecutionEnabled || editorBridgeEnabled) && !projectRoot) {
    throw new GodoMasterError(
      "GODOMASTER_PROJECT_ROOT or CLAUDE_PROJECT_DIR is required when writes, engine execution, editor bridge, or process launch are enabled.",
      { code: "PROJECT_ROOT_REQUIRED" },
    );
  }

  return {
    skillRoot,
    projectRoot,
    allowProjectRootOverride: env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE === "1",
    allowUnconfiguredProjectRoot: env.GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT === "1",
    writesEnabled,
    processLaunchEnabled,
    engineExecutionEnabled,
    editorBridgeEnabled,
    editorBridgeHost,
    editorBridgePort,
    editorBridgeToken,
    godotPath,
  };
}

export function isInsideRoot(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  if (process.platform === "win32") {
    const folded = rel.toLowerCase();
    return folded === "" || (!folded.startsWith(`..${sep}`) && folded !== ".." && !isAbsolute(folded));
  }
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel));
}

function assertAllowedProjectRoot(path: string): void {
  const segments = path.split(/[\\/]+/).filter(Boolean);
  for (const segment of segments) {
    const folded = segment.toLowerCase();
    if ([".git", ".godot", "node_modules"].includes(folded) || /^\.env(?:\.|$)/.test(folded)) {
      throw new GodoMasterError(`Blocked project root segment: ${segment}`, { code: "PATH_FORBIDDEN" });
    }
  }
}

function isWindowsNamespacePath(path: string): boolean {
  return process.platform === "win32" && path.replace(/\\/g, "/").startsWith("//");
}

function assertSafeProjectRootInput(path: string): void {
  if (isWindowsNamespacePath(path)) {
    throw new GodoMasterError("UNC and Windows device namespace project roots are not allowed.", { code: "PATH_FORBIDDEN" });
  }
  assertAllowedProjectRoot(path);
}

export function resolveProjectRoot(explicitPath: string | undefined, config: ServerConfig): string {
  const configuredRoot = config.projectRoot
    ? existingDirectory(config.projectRoot, "Configured project root")
    : null;
  if (!configuredRoot && explicitPath && !config.allowUnconfiguredProjectRoot) {
    throw new GodoMasterError(
      "Explicit project roots are disabled when no project sandbox is configured. Set GODOMASTER_PROJECT_ROOT or GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1.",
      { code: "PROJECT_ROOT_NOT_ALLOWED" },
    );
  }
  const selected = explicitPath || config.projectRoot;
  if (!selected) {
    throw new GodoMasterError("A project root is required. Pass projectRoot or set GODOMASTER_PROJECT_ROOT.", { code: "PROJECT_ROOT_REQUIRED" });
  }
  if (!isAbsolute(selected)) {
    throw new GodoMasterError("Project root must be an absolute path.", { code: "INVALID_INPUT" });
  }
  assertSafeProjectRootInput(selected);
  const resolved = existingDirectory(selected, "Project root");
  if (isWindowsNamespacePath(resolved)) {
    throw new GodoMasterError("UNC and Windows device namespace project roots are not allowed.", { code: "PATH_FORBIDDEN" });
  }
  assertAllowedProjectRoot(resolved);
  if (explicitPath && configuredRoot && !config.allowProjectRootOverride) {
    if (!isInsideRoot(configuredRoot, resolved)) {
      throw new GodoMasterError("Project root escapes GODOMASTER_PROJECT_ROOT. Set GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1 to allow it.", { code: "PATH_FORBIDDEN" });
    }
  }
  return resolved;
}
