import { realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { GodoMasterError } from "./errors.js";

export interface ServerConfig {
  skillRoot: string;
  projectRoot: string | null;
  allowProjectRootOverride: boolean;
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
  const projectRoot = configuredProjectRoot
    ? existingDirectory(configuredProjectRoot, "GodoMaster project root")
    : null;
  if (projectRoot) assertAllowedProjectRoot(projectRoot);
  const configuredGodotPath = env.GODOMASTER_GODOT_PATH;
  const godotPath = configuredGodotPath
    ? existingFile(configuredGodotPath, "GodoMaster Godot path")
    : null;

  return {
    skillRoot,
    projectRoot,
    allowProjectRootOverride: env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE === "1",
    godotPath,
  };
}

function isInsideRoot(root: string, candidate: string): boolean {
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

export function resolveProjectRoot(explicitPath: string | undefined, config: ServerConfig): string {
  const selected = explicitPath || config.projectRoot;
  if (!selected) {
    throw new Error("A project root is required. Pass projectRoot or set GODOMASTER_PROJECT_ROOT.");
  }
  if (!isAbsolute(selected)) {
    throw new Error("Project root must be an absolute path.");
  }
  const resolved = existingDirectory(selected, "Project root");
  assertAllowedProjectRoot(resolved);
  const configuredRoot = config.projectRoot
    ? existingDirectory(config.projectRoot, "Configured project root")
    : null;
  if (explicitPath && configuredRoot && !config.allowProjectRootOverride) {
    if (!isInsideRoot(configuredRoot, resolved)) {
      throw new Error("Project root escapes GODOMASTER_PROJECT_ROOT. Set GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1 to allow it.");
    }
  }
  return resolved;
}
