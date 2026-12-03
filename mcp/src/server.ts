import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ServerConfig } from "./config.js";
import { resolveProjectRoot } from "./config.js";
import { buildIndex } from "./index/build-index.js";
import { catalog } from "./tools/catalog.js";
import { searchKnowledge } from "./tools/search-knowledge.js";
import { getReference } from "./tools/get-reference.js";
import { getVersionInfo } from "./tools/get-version-info.js";
import { planAcceptance } from "./tools/plan-acceptance.js";
import { inspectProjectStatic } from "./tools/inspect-project-static.js";
import { generateCode } from "./tools/generate-code.js";
import { detectGodot } from "./godot/detect-context.js";
import { registerResources } from "./resources/register-resources.js";
import {
  acceptancePlanOutputSchema,
  catalogOutputSchema,
  generatedCodeOutputSchema,
  godotDetectionOutputSchema,
  referenceOutputSchema,
  searchOutputSchema,
  staticAuditOutputSchema,
  versionInfoOutputSchema,
} from "./schemas.js";

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function textResult(data: unknown) {
  const structured = { ...(data as Record<string, unknown>), schemaVersion: 1 as const };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }],
    structuredContent: structured,
  };
}

function errorResult(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text" as const, text: `GodoMaster MCP error: ${message}` }],
    isError: true,
  };
}

async function guarded(data: () => unknown | Promise<unknown>) {
  try {
    return textResult(await data());
  } catch (error) {
    return errorResult(error);
  }
}

export async function createServer(config: ServerConfig): Promise<McpServer> {
  const index = await buildIndex(config.skillRoot);
  const server = new McpServer({
    name: "godomaster",
    version: index.release.version,
  });

  server.registerTool(
    "godomaster_catalog",
    {
      title: "GodoMaster Catalog",
      description: "List GodoMaster references, routes, capabilities, templates, and index statistics without loading full documents.",
      inputSchema: z.object({
        domain: z.string().min(1).max(120).optional(),
        includeSections: z.boolean().optional(),
      }),
      outputSchema: catalogOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => catalog(index, input)),
  );

  server.registerTool(
    "godomaster_search_knowledge",
    {
      title: "Search GodoMaster Knowledge",
      description: "Search canonical GodoMaster references using deterministic lexical matching and transparent Chinese/English alias expansion.",
      inputSchema: z.object({
        query: z.string().min(2).max(200),
        referenceIds: z.array(z.string()).max(22).optional(),
        contentTypes: z.array(z.enum(["heading", "prose", "checklist", "code", "route"])).optional(),
        limit: z.number().int().min(1).max(20).optional(),
        offset: z.number().int().min(0).optional(),
      }),
      outputSchema: searchOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => searchKnowledge(index, input)),
  );

  server.registerTool(
    "godomaster_get_reference",
    {
      title: "Read GodoMaster Reference",
      description: "Read a canonical reference overview, checklist, section, or full document with source hashes and line numbers.",
      inputSchema: z.object({
        referenceId: z.string().min(1).max(120),
        sectionId: z.string().min(1).max(200).optional(),
        part: z.enum(["overview", "checklist", "full", "section"]).optional(),
        includeRelated: z.boolean().optional(),
        maxChars: z.number().int().min(1_000).max(30_000).optional(),
      }),
      outputSchema: referenceOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => getReference(index, input)),
  );

  server.registerTool(
    "godomaster_get_version_info",
    {
      title: "GodoMaster Version Information",
      description: "Return release version, documented Godot range, version-gate decisions, and reported validation evidence without detecting or launching an engine.",
      inputSchema: z.object({
        engineVersion: z.string().min(1).max(80).optional(),
        capability: z.string().min(1).max(160).optional(),
      }),
      outputSchema: versionInfoOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => getVersionInfo(index, input)),
  );

  server.registerTool(
    "godomaster_detect_godot",
    {
      title: "Detect Godot Version",
      description: "Detect the configured Godot executable with a fixed --version probe, or record a user-supplied engine version. Does not execute project code.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        engineVersion: z.string().min(1).max(80).optional(),
      }),
      outputSchema: godotDetectionOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => {
      const projectRoot = input.projectRoot || config.projectRoot
        ? resolveProjectRoot(input.projectRoot, config)
        : null;
      return detectGodot(input, {
        projectRoot,
        godotPath: config.godotPath,
        index,
      });
    }),
  );

  server.registerTool(
    "godomaster_inspect_project_static",
    {
      title: "Inspect Godot Project Statically",
      description: "Perform read-only static checks on a Godot project. This does not invoke Godot or prove that scripts, scenes, shaders, tests, or exports pass.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        engineVersion: z.string().min(1).max(80).optional(),
      }),
      outputSchema: staticAuditOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => {
      const projectRoot = resolveProjectRoot(input.projectRoot, config);
      return inspectProjectStatic(projectRoot, index, input.engineVersion);
    }),
  );

  server.registerTool(
    "godomaster_plan_acceptance",
    {
      title: "Plan GodoMaster Acceptance",
      description: "Create a version-aware acceptance plan from canonical checklists. All items remain pending and no Godot process is launched.",
      inputSchema: z.object({
        task: z.string().min(1).max(300),
        primaryReference: z.string().min(1).max(120),
        companionReferences: z.array(z.string()).max(2).optional(),
        engineVersion: z.string().min(1).max(80).optional(),
        risk: z.enum(["low", "medium", "high"]).optional(),
        validationDepth: z.enum(["document_review", "static_check", "parser", "unit", "scene", "runtime", "visual", "export", "performance"]).optional(),
      }),
      outputSchema: acceptancePlanOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => planAcceptance(index, input)),
  );

  server.registerTool(
    "godomaster_generate_code",
    {
      title: "Generate GodoMaster Code Template",
      description: "Return a curated canonical code template with source, constraints, dependencies, and acceptance items. No files are written.",
      inputSchema: z.object({
        templateId: z.string().min(1).max(120),
      }),
      outputSchema: generatedCodeOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => generateCode(input.templateId, index)),
  );

  registerResources(server, index);

  server.registerPrompt(
    "godomaster_intake",
    {
      title: "GodoMaster Intake",
      description: "Collect the minimum Godot project context before implementation.",
    },
    () => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: "Collect the exact Godot version, GDScript or C#, 2D or 3D, renderer, target platforms, project stage, requested behavior, constraints, reproduction steps, non-goals, and required validation depth. Ask only for missing facts that change the solution.",
        },
      }],
    }),
  );

  server.registerPrompt(
    "godomaster_implement_with_evidence",
    {
      title: "Implement With Evidence",
      description: "Enforce the GodoMaster Detect, Route, Implement, Validate, Report workflow.",
    },
    () => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: "Use GodoMaster to detect the project context, route to one primary and at most two companion references, implement the smallest coherent change, validate at the appropriate depth, and report what actually ran, evidence, limitations, and rollback. Never claim a check passed without running it.",
        },
      }],
    }),
  );

  server.registerPrompt(
    "godomaster_review_change",
    {
      title: "Review a Godot Change",
      description: "Review a diff against version gates, canonical references, and acceptance criteria.",
      argsSchema: z.object({ diff: z.string().min(1).max(30_000) }),
    },
    ({ diff }) => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Review this Godot diff against the detected engine version, relevant GodoMaster references, and acceptance criteria. Identify concrete defects, version risks, missing tests, and unsupported claims.\n\n${diff}`,
        },
      }],
    }),
  );

  server.registerPrompt(
    "godomaster_acceptance_report",
    {
      title: "Acceptance Report",
      description: "Produce an evidence-based acceptance report with passed, failed, not run, and blocked states.",
      argsSchema: z.object({ task: z.string().min(1).max(300), evidence: z.string().max(30_000).optional() }),
    },
    ({ task, evidence }) => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Create an acceptance report for: ${task}\n\nSeparate passed, failed, not run, and blocked. Include commands, exit codes, logs, screenshots, or explicit missing evidence. Process startup alone is not acceptance.\n\nEvidence:\n${evidence ?? "No evidence supplied."}`,
        },
      }],
    }),
  );

  return server;
}
