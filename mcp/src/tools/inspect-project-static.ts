import { isAbsolute } from "node:path";
import { inspectProjectStatic } from "../static-project.js";
import type { SkillIndex, StaticAuditOptions, StaticAuditOutput } from "../types.js";

export { inspectProjectStatic } from "../static-project.js";

export const inspectProjectStaticTool = {
  name: "inspect_project_static",
  description:
    "Read-only static audit of a Godot project. Checks project configuration, resource paths, global class names, version-sensitive APIs, and renderer/shader conflicts without starting Godot.",
  inputSchema: {
    type: "object",
    properties: {
      projectRoot: {
        type: "string",
        description: "Absolute path to the Godot project root.",
      },
      engineVersion: {
        type: "string",
        description: "Optional exact Godot engine version used for API compatibility checks.",
      },
      offset: { type: "integer", minimum: 0 },
      limit: { type: "integer", minimum: 1, maximum: 500 },
      status: { type: "string", enum: ["pass", "fail", "warn", "info"] },
      ruleId: { type: "string" },
      file: { type: "string" },
      confidence: { type: "string", enum: ["definite", "documented", "heuristic"] },
      includePasses: { type: "boolean" },
    },
    required: ["projectRoot"],
    additionalProperties: false,
  },
} as const;

export async function executeInspectProjectStatic(
  args: StaticAuditOptions & { projectRoot: string; engineVersion?: string },
  index: SkillIndex,
): Promise<StaticAuditOutput> {
  if (!args || typeof args.projectRoot !== "string" || !isAbsolute(args.projectRoot)) {
    throw new Error("projectRoot must be a non-empty absolute path.");
  }
  if (args.engineVersion !== undefined && typeof args.engineVersion !== "string") {
    throw new Error("engineVersion must be a string when provided.");
  }
  return inspectProjectStatic(args.projectRoot, index, args.engineVersion, args);
}
