import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export interface ServerConfig {
  skillRoot: string;
  projectRoot: string | null;
  allowProjectRootOverride: boolean;
}

function existingDirectory(path: string, label: string): string {
  try {
    return realpathSync(path);
  } catch {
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

  return {
    skillRoot,
    projectRoot,
    allowProjectRootOverride: env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE === "1",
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

export function resolveProjectRoot(explicitPath: string | undefined, config: ServerConfig): string {
  const selected = explicitPath || config.projectRoot;
  if (!selected) {
    throw new Error("A project root is required. Pass projectRoot or set GODOMASTER_PROJECT_ROOT.");
  }
  if (!isAbsolute(selected)) {
    throw new Error("Project root must be an absolute path.");
  }
  const resolved = existingDirectory(selected, "Project root");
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
