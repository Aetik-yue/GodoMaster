import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { ServerConfig } from "./config.js";
import { resolveProjectRoot } from "./config.js";
import { IndexStore } from "./index-store.js";
import { routeTask } from "./index/route-task.js";
import { findReference } from "./index/get-reference.js";
import { evaluateAcceptance } from "./index/evaluate-acceptance.js";
import { errorPayload, GodoMasterError } from "./errors.js";
import { catalog } from "./tools/catalog.js";
import { searchKnowledge } from "./tools/search-knowledge.js";
import { getReference } from "./tools/get-reference.js";
import { getVersionInfo } from "./tools/get-version-info.js";
import { planAcceptance } from "./tools/plan-acceptance.js";
import { inspectProjectStatic } from "./tools/inspect-project-static.js";
import { generateCode } from "./tools/generate-code.js";
import { readProjectFile } from "./tools/read-project-file.js";
import { createProject } from "./tools/create-project.js";
import { writeCode } from "./tools/write-code.js";
import { launchGodot } from "./godot/launch-provider.js";
import { detectGodot } from "./godot/detect-context.js";
import { registerResources } from "./resources/register-resources.js";
import {
  acceptancePlanOutputSchema,
  acceptancePlanInputSchema,
  acceptanceEvaluationOutputSchema,
  acceptanceEvidenceSchema,
  catalogOutputSchema,
  indexRefreshOutputSchema,
  routeTaskOutputSchema,
  generatedCodeOutputSchema,
  godotDetectionOutputSchema,
  referenceOutputSchema,
  searchOutputSchema,
  staticAuditOutputSchema,
  versionInfoOutputSchema,
  readProjectFileOutputSchema,
  writeCodeOutputSchema,
  createProjectOutputSchema,
  godotLaunchOutputSchema,
} from "./schemas.js";

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const writeAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
} as const;

const launchAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
} as const;

function textResult(data: unknown) {
  const structured = { ...(data as Record<string, unknown>), schemaVersion: 1 as const };
  return {
    content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }],
    structuredContent: structured,
  };
}

function errorResult(error: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(errorPayload(error), null, 2) }],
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

function normalizeSdkToolErrors(server: McpServer): void {
  const protocol = server.server;
  const setRequestHandler = protocol.setRequestHandler.bind(protocol);
  protocol.setRequestHandler = ((method: string, handler: unknown) => {
    if (method !== "tools/call" || typeof handler !== "function") {
      return (setRequestHandler as (...args: unknown[]) => unknown)(method, handler);
    }
    return (setRequestHandler as (...args: unknown[]) => unknown)(method, async (request: unknown, context: unknown) => {
      const result = await (handler as (request: unknown, context: unknown) => Promise<unknown>)(request, context);
      if (typeof result !== "object" || result === null || !("isError" in result) || result.isError !== true) {
        return result;
      }
      const content = "content" in result && Array.isArray(result.content) ? result.content : [];
      const message = content
        .filter((item) => typeof item === "object" && item !== null && "type" in item && item.type === "text" && "text" in item)
        .map((item) => String(item.text))
        .join("\n");
      try {
        const existing = JSON.parse(message) as { schemaVersion?: unknown; error?: unknown };
        if (existing.schemaVersion === 1 && existing.error) return result;
      } catch {
        // SDK validation errors are plain text and are normalized below.
      }
      return errorResult(new GodoMasterError(message, {
        code: /output validation/i.test(message) ? "INTERNAL_ERROR" : "INVALID_INPUT",
      }));
    });
  }) as typeof protocol.setRequestHandler;
}

export async function createServer(config: ServerConfig): Promise<McpServer> {
  const indexStore = await IndexStore.create({ skillRoot: config.skillRoot });
  const server = new McpServer({
    name: "godomaster",
    version: indexStore.get().release.version,
  });
  normalizeSdkToolErrors(server);

  server.registerTool(
    "godomaster_catalog",
    {
      title: "GodoMaster Catalog",
      description: "List lifecycle stages, references, routes, capabilities, templates, and index statistics without loading full documents.",
      inputSchema: z.object({
        domain: z.string().min(1).max(120).optional(),
        lifecycleStage: z.string().min(1).max(80).optional(),
        includeSections: z.boolean().optional(),
      }),
      outputSchema: catalogOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => catalog(indexStore.get(), input, (await indexStore.status()).stale)),
  );

  server.registerTool(
    "godomaster_route_task",
    {
      title: "Route GodoMaster Task",
      description: "Rank canonical GodoMaster routes for a task and return a ready-to-use acceptance-plan input. Routing is deterministic guidance, not proof of project correctness.",
      inputSchema: z.object({
        task: z.string().min(3).max(300),
        limit: z.number().int().min(1).max(10).optional(),
        engineVersion: z.string().min(1).max(80).optional(),
        lifecycleStage: z.string().min(1).max(80).optional(),
      }),
      outputSchema: routeTaskOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => routeTask(indexStore.get(), input)),
  );

  server.registerTool(
    "godomaster_search_knowledge",
    {
      title: "Search GodoMaster Knowledge",
      description: "Search canonical GodoMaster references using deterministic lexical matching and transparent Chinese/English alias expansion.",
      inputSchema: z.object({
        query: z.string().min(2).max(200),
        referenceIds: z.array(z.string()).max(64).optional(),
        contentTypes: z.array(z.enum(["heading", "prose", "checklist", "code", "route"])).optional(),
        limit: z.number().int().min(1).max(20).optional(),
        offset: z.number().int().min(0).optional(),
      }),
      outputSchema: searchOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => searchKnowledge(indexStore.get(), input)),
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
    (input) => guarded(() => getReference(indexStore.get(), input)),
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
    (input) => guarded(() => getVersionInfo(indexStore.get(), input)),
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
        index: indexStore.get(),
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
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(500).optional(),
        status: z.enum(["pass", "fail", "warn", "info"]).optional(),
        ruleId: z.string().min(1).max(160).optional(),
        file: z.string().min(1).max(500).optional(),
        confidence: z.enum(["definite", "documented", "heuristic"]).optional(),
        includePasses: z.boolean().optional(),
      }),
      outputSchema: staticAuditOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => {
      const projectRoot = resolveProjectRoot(input.projectRoot, config);
      return inspectProjectStatic(projectRoot, indexStore.get(), input.engineVersion, input);
    }),
  );

  server.registerTool(
    "godomaster_plan_acceptance",
    {
      title: "Plan GodoMaster Acceptance",
      description: "Create a lifecycle-stage-aware acceptance plan from canonical checklists. All items remain pending and no Godot process is launched.",
      inputSchema: z.object({
        task: z.string().min(1).max(300),
        primaryReference: z.string().min(1).max(120),
        companionReferences: z.array(z.string()).max(2).optional(),
        engineVersion: z.string().min(1).max(80).optional(),
        projectRoot: z.string().min(1).optional(),
        risk: z.enum(["low", "medium", "high"]).optional(),
        validationDepth: z.enum(["document_review", "design_review", "market_review", "production_review", "legal_review", "community_review", "analytics_review", "static_check", "parser", "unit", "scene", "runtime", "visual", "export", "release_readiness", "performance"]).optional(),
      }),
      outputSchema: acceptancePlanOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => {
      const { projectRoot: explicitRoot, ...planInput } = input;
      const primary = findReference(indexStore.get(), input.primaryReference);
      const technicalStage = ["foundation", "implementation", "release"].includes(primary.lifecycleStage);
      if (!explicitRoot || !technicalStage) return planAcceptance(indexStore.get(), planInput);
      const projectRoot = resolveProjectRoot(explicitRoot, config);
      const audit = await inspectProjectStatic(projectRoot, indexStore.get(), input.engineVersion, {
        includePasses: false,
        limit: 100,
      });
      return planAcceptance(indexStore.get(), {
        ...planInput,
        staticPrechecks: audit.findings,
        preflight: {
          summary: audit.summary,
          coverage: audit.coverage,
          totalFindings: audit.totalFindings,
          returnedFindingCount: audit.returnedFindingCount,
          omittedFindingCount: audit.omittedFindingCount,
          ...(audit.nextOffset !== undefined ? { nextOffset: audit.nextOffset } : {}),
          resultTruncation: audit.resultTruncation,
          resultFingerprint: audit.resultFingerprint,
          limitations: audit.limitations,
        },
      });
    }),
  );

  server.registerTool(
    "godomaster_evaluate_acceptance",
    {
      title: "Evaluate GodoMaster Acceptance Evidence",
      description: "Evaluate user-supplied evidence against an acceptance plan without running commands or Godot. Returns deterministic completion, failure, blocking, and missing-evidence states.",
      inputSchema: z.object({
        plan: acceptancePlanInputSchema,
        evidence: z.array(acceptanceEvidenceSchema).max(500),
      }),
      outputSchema: acceptanceEvaluationOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => evaluateAcceptance(indexStore.get(), input)),
  );

  server.registerTool(
    "godomaster_generate_code",
    {
      title: "Generate GodoMaster Code Template",
      description: "Return a curated canonical code or document template with source, constraints, dependencies, and acceptance items. No files are written.",
      inputSchema: z.object({
        templateId: z.string().min(1).max(120),
      }),
      outputSchema: generatedCodeOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(() => generateCode(input.templateId, indexStore.get())),
  );

  server.registerTool(
    "godomaster_read_project_file",
    {
      title: "Read Project Text File",
      description: "Read a UTF-8 text file inside the configured project root with line pagination and SHA-256. Read-only.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        path: z.string().min(1).max(500),
        offset: z.number().int().min(0).optional(),
        limit: z.number().int().min(1).max(2_000).optional(),
        maxChars: z.number().int().min(1_000).max(30_000).optional(),
      }),
      outputSchema: readProjectFileOutputSchema,
      annotations: readOnlyAnnotations,
    },
    (input) => guarded(async () => {
      const projectRoot = resolveProjectRoot(input.projectRoot, config);
      const { projectRoot: _projectRoot, ...readInput } = input;
      return readProjectFile(projectRoot, readInput);
    }),
  );

  server.registerTool(
    "godomaster_create_project",
    {
      title: "Create Godot Project Scaffold",
      description: "Create a minimal Godot 4 project scaffold inside the configured project sandbox. Requires GODOMASTER_ENABLE_WRITES=1; dryRun is supported.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        projectName: z.string().min(1).max(120),
        renderer: z.enum(["forward_plus", "mobile", "gl_compatibility"]),
        engineVersion: z.string().min(1).max(80),
        dryRun: z.boolean().optional(),
      }),
      outputSchema: createProjectOutputSchema,
      annotations: writeAnnotations,
    },
    (input) => guarded(() => createProject(input, config.projectRoot, config.writesEnabled)),
  );

  server.registerTool(
    "godomaster_write_code",
    {
      title: "Write Project Code Files",
      description: "Create or replace allowlisted UTF-8 code and text files inside the configured project sandbox. Existing files require expectedSha256. Requires GODOMASTER_ENABLE_WRITES=1; dryRun is supported.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        files: z.array(z.object({
          path: z.string().min(1).max(500),
          content: z.string().max(524_288),
          expectedSha256: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
        })).min(1).max(20),
        dryRun: z.boolean().optional(),
      }),
      outputSchema: writeCodeOutputSchema,
      annotations: writeAnnotations,
    },
    (input) => guarded(async () => {
      const projectRoot = resolveProjectRoot(input.projectRoot, config);
      return writeCode(projectRoot, { files: input.files, dryRun: input.dryRun }, config.writesEnabled);
    }),
  );

  server.registerTool(
    "godomaster_launch_project",
    {
      title: "Launch Godot Project",
      description: "Launch the configured Godot executable with fixed argv for editor or game mode. Requires GODOMASTER_ENABLE_PROCESS_LAUNCH=1; dryRun validates and returns argv without spawning.",
      inputSchema: z.object({
        projectRoot: z.string().min(1).optional(),
        mode: z.enum(["editor", "game"]),
        dryRun: z.boolean().optional(),
      }),
      outputSchema: godotLaunchOutputSchema,
      annotations: launchAnnotations,
    },
    (input) => guarded(async () => {
      if (!config.projectRoot) {
        throw new GodoMasterError("A configured project root is required for process launch.", { code: "PROJECT_ROOT_REQUIRED" });
      }
      const projectRoot = resolveProjectRoot(input.projectRoot, config);
      return launchGodot(input, {
        projectRoot,
        godotPath: config.godotPath,
        launchEnabled: config.processLaunchEnabled,
      });
    }),
  );

  server.registerTool(
    "godomaster_refresh_index",
    {
      title: "Refresh GodoMaster Index",
      description: "Atomically rebuild the in-memory canonical index after skill, template, or alias changes. Does not write files or invoke Godot.",
      inputSchema: z.object({}),
      outputSchema: indexRefreshOutputSchema,
      annotations: readOnlyAnnotations,
    },
    () => guarded(async () => ({ refreshed: true, index: await indexStore.refresh() })),
  );

  registerResources(server, indexStore);

  server.registerPrompt(
    "godomaster_intake",
    {
      title: "GodoMaster Intake",
      description: "Collect the minimum lifecycle, product, and technical context before planning or implementation.",
    },
    () => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: "Collect the lifecycle stage, audience, core fantasy, scope, team, budget, timeline, monetization, target platforms, exact Godot version and language when technical work is involved, requested outcome, constraints, non-goals, available evidence, and required review depth. Ask only for missing facts that change the next decision.",
        },
      }],
    }),
  );

  server.registerPrompt(
    "godomaster_implement_with_evidence",
    {
      title: "Implement With Evidence",
      description: "Enforce the GodoMaster Stage, Route, Produce, Validate, and Report workflow.",
    },
    () => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: "Use GodoMaster to identify the lifecycle stage and product context, route to one primary and the necessary companion references, produce the smallest coherent decision or artifact, validate at the stage-appropriate depth, and report what actually ran, evidence, limitations, owners, and rollback. Never claim a check, review, playtest, or approval happened without evidence.",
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
      description: "Produce an evidence-based acceptance report with passed, failed, blocked, not run, and not-applicable states.",
      argsSchema: z.object({ task: z.string().min(1).max(300), evidence: z.string().max(30_000).optional() }),
    },
    ({ task, evidence }) => ({
      messages: [{
        role: "user",
        content: {
          type: "text",
          text: `Create an acceptance report for: ${task}\n\nSeparate passed, failed, blocked, not run, and not applicable. Include commands, exit codes, logs, screenshots, approvals, or explicit missing evidence. Process startup alone is not acceptance.\n\nEvidence:\n${evidence ?? "No evidence supplied."}`,
        },
      }],
    }),
  );

  return server;
}
