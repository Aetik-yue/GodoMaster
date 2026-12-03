import { realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { summarizeProjectConfig } from "../index/project-config.js";
import { SafeFsError, readTextFile } from "../lib/safe-fs.js";
import { getVersionInfo, versionSupports } from "../index/versions.js";
import type { VersionInfoOutput } from "../index/versions.js";
import type { SkillIndex } from "../types.js";
import {
  defaultGodotVersionProvider,
  parseGodotVersionOutput,
  type GodotVersionProbe,
  type GodotVersionProvider,
} from "./version-provider.js";

export interface DetectGodotInput {
  projectRoot?: string | undefined;
  engineVersion?: string | undefined;
}

export interface DetectGodotContext {
  projectRoot: string | null;
  godotPath: string | null;
  index: SkillIndex;
  versionProvider?: GodotVersionProvider;
}

export interface GodotDetectionOutput {
  project: {
    configVersion: number | null;
    minimumEngineVersion: string | null;
    renderer: string | null;
  };
  engine: {
    status: GodotVersionProbe["status"];
    source: "configured_executable" | "user_supplied" | "none";
    exactVersion: string | null;
    normalizedVersion: string | null;
    raw: string | null;
    rawVersion: string | null;
    prerelease: boolean | null;
    executablePath: string | null;
    probeArgv: readonly string[];
    godotInvoked: boolean;
  };
  versionInfo: VersionInfoOutput;
  projectCodeExecuted: false;
  projectFilesWrittenByServer: false;
  warnings: string[];
}

async function resolveProjectRoot(input: DetectGodotInput, context: DetectGodotContext): Promise<string | null> {
  const selected = input.projectRoot ?? context.projectRoot;
  if (!selected) return null;
  if (!isAbsolute(selected)) throw new Error("Project root must be an absolute path.");
  try {
    return await realpath(selected);
  } catch {
    throw new Error(`Project root does not exist or is not accessible: ${selected}`);
  }
}

function manualProbe(version: string): GodotVersionProbe {
  const raw = version.trim();
  const parsed = parseGodotVersionOutput(raw);
  if (!parsed) {
    return {
      status: "invalid_output",
      source: "user_supplied",
      executablePath: null,
      exactVersion: null,
      raw: null,
      prerelease: null,
      godotInvoked: false,
      probeArgv: ["--version"],
      message: `Could not parse the manually supplied Godot version “${raw}”.`,
    };
  }
  return {
    status: "manual",
    source: "user_supplied",
    executablePath: null,
    exactVersion: parsed.exactVersion,
    raw,
    prerelease: parsed.prerelease,
    godotInvoked: false,
    probeArgv: ["--version"],
    message: parsed.prerelease
      ? "Using a manually supplied Godot prerelease; it does not satisfy stable-engine minimum requirements."
      : "Using the manually supplied Godot engine version.",
  };
}

export async function detectGodot(
  input: DetectGodotInput,
  context: DetectGodotContext,
): Promise<GodotDetectionOutput> {
  const projectRoot = await resolveProjectRoot(input, context);
  const warnings: string[] = [];
  let content: string | null = null;
  if (projectRoot) {
    try {
      content = (await readTextFile(projectRoot, "project.godot", 1024 * 1024)).content;
    } catch (error) {
      if (error instanceof SafeFsError && error.message.startsWith("Path does not exist")) {
        warnings.push("project.godot was not found; project engine settings are unavailable.");
      } else {
        throw error;
      }
    }
  } else {
    warnings.push("No project root was supplied; project engine settings are unavailable.");
  }
  const project = summarizeProjectConfig(content ?? "");

  const provider = context.versionProvider ?? defaultGodotVersionProvider;
  const probe = input.engineVersion !== undefined
    ? manualProbe(input.engineVersion)
    : context.godotPath
      ? await provider({ projectRoot, godotPath: context.godotPath })
      : await defaultGodotVersionProvider({ projectRoot, godotPath: null });

  const engineVersion = probe.exactVersion ? (probe.raw ?? probe.exactVersion) : undefined;
  const versionInfo = getVersionInfo(context.index, {
    ...(engineVersion ? { engineVersion } : {}),
  });
  warnings.push(...versionInfo.warnings);

  if (probe.prerelease) {
    warnings.push("A Godot prerelease was supplied or detected; stable-engine minimum requirements are not satisfied.");
  }
  if (
    probe.exactVersion &&
    project.minimumEngineVersion &&
    versionSupports(engineVersion ?? probe.exactVersion, project.minimumEngineVersion) === false
  ) {
    warnings.push(
      `Detected Godot ${probe.exactVersion} does not satisfy project.godot minimum ${project.minimumEngineVersion}.`,
    );
  }
  if (probe.status !== "detected" && probe.status !== "manual") {
    warnings.push(probe.message);
  }

  return {
    project: {
      configVersion: project.configVersion,
      minimumEngineVersion: project.minimumEngineVersion,
      renderer: project.renderer,
    },
    engine: {
      status: probe.status,
      source: probe.source,
      exactVersion: probe.exactVersion,
      normalizedVersion: probe.exactVersion,
      raw: probe.raw,
      rawVersion: probe.raw,
      prerelease: probe.prerelease,
      executablePath: probe.executablePath,
      probeArgv: probe.probeArgv,
      godotInvoked: probe.godotInvoked,
    },
    versionInfo,
    projectCodeExecuted: false,
    projectFilesWrittenByServer: false,
    warnings,
  };
}
