import { z } from "zod";

const schemaVersion = z.literal(1);
const stringArray = z.array(z.string());
const acceptanceMethod = z.enum([
  "document_review",
  "design_review",
  "market_review",
  "production_review",
  "legal_review",
  "community_review",
  "analytics_review",
  "static_check",
  "parser",
  "unit",
  "scene",
  "runtime",
  "visual",
  "export",
  "release_readiness",
  "performance",
]);

const lifecycleStageSchema = z.object({
  id: z.string(),
  order: z.number().int(),
  name: z.object({ en: z.string(), zh: z.string() }),
  description: z.object({ en: z.string(), zh: z.string() }),
  entryEvidence: z.string(),
  exitEvidence: z.string(),
  referenceIds: stringArray,
});

const routeSchema = z.object({
  task: z.string(),
  primary: z.string(),
  companions: stringArray,
  sourceLine: z.number().int(),
});

const capabilitySchema = z.object({
  id: z.string(),
  label: z.string(),
  rawMinimum: z.string(),
  minimumVersion: z.string().nullable(),
  fallback: z.string(),
  verificationRequired: z.string(),
  sourceLine: z.number().int(),
});

const templateParameterSchema = z.object({
  name: z.string(),
  type: z.string(),
  default: z.string().optional(),
  description: z.string(),
});

const codeTemplateSchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: z.enum(["gdscript", "scene", "shader", "test", "config", "document"]),
  sourceReference: z.string(),
  sourceSection: z.string(),
  additionalSourceSections: stringArray.optional(),
  includeAllCodeBlocks: z.boolean().optional(),
  minimumVersion: z.string().nullable(),
  constraints: stringArray,
  dependencies: stringArray,
  parameters: z.array(templateParameterSchema),
  acceptanceItemIds: stringArray,
  reviewStatus: z.enum(["reviewed", "needs_fix", "unverified"]),
});

const sectionSummarySchema = z.object({
  id: z.string(),
  heading: z.string(),
  headingPath: stringArray,
  level: z.number().int(),
  lineStart: z.number().int(),
  lineEnd: z.number().int(),
  excerpt: z.string(),
  codeBlockCount: z.number().int(),
});

const acceptanceItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  sourceLine: z.number().int(),
  condition: z.string().nullable(),
  method: acceptanceMethod,
  automation: z.enum(["candidate", "manual_only"]),
  evidenceRequired: z.string(),
});

const validationEvidenceSchema = z.object({
  engineVersion: z.string(),
  scope: z.string(),
  evidenceType: z.enum(["release_note", "test_run", "ci_job", "manual_report"]),
  source: z.string(),
  status: z.enum(["reported", "verified"]),
});

const releaseSchema = z.object({
  name: z.string(),
  version: z.string(),
  source: z.string(),
  documentationRange: z.object({
    min: z.string(),
    max: z.string(),
    source: z.string(),
  }),
  validationEvidence: z.array(validationEvidenceSchema),
  limitations: stringArray,
});

export const indexRefreshOutputSchema = z.object({
  schemaVersion,
  refreshed: z.literal(true),
  index: z.object({
    releaseVersion: z.string(),
    indexHash: z.string(),
    builtAt: z.string(),
    sourceFileCount: z.number().int(),
    sourceFingerprint: z.string(),
    referenceCount: z.number().int(),
    templateCount: z.number().int(),
    stale: z.boolean(),
  }),
});

export const catalogOutputSchema = z.object({
  schemaVersion,
  domain: z.string().nullable(),
  lifecycleStage: z.string().nullable(),
  lifecycle: z.array(lifecycleStageSchema),
  release: z.object({
    name: z.string(),
    version: z.string(),
    source: z.string(),
    documentationRange: z.object({
      min: z.string(),
      max: z.string(),
      source: z.string(),
    }),
  }),
  references: z.array(z.object({
    id: z.string(),
    order: z.number().int(),
    lifecycleStage: z.string(),
    title: z.string(),
    description: z.string(),
    path: z.string(),
    contentHash: z.string(),
    lineCount: z.number().int(),
    checklistItemCount: z.number().int(),
    codeBlockCount: z.number().int(),
    route: routeSchema.nullable(),
    sections: z.array(sectionSummarySchema).optional(),
  })),
  routes: z.array(routeSchema),
  capabilities: z.array(capabilitySchema),
  templates: z.array(codeTemplateSchema),
  freshness: z.object({
    builtAt: z.string(),
    sourceFileCount: z.number().int(),
    sourceFingerprint: z.string(),
    stale: z.boolean(),
  }),
  stats: z.object({
    referenceCount: z.number().int(),
    checklistItemCount: z.number().int(),
    codeBlockCount: z.number().int(),
    indexHash: z.string(),
    templateCount: z.number().int(),
  }),
  warnings: stringArray,
});

export const routeTaskOutputSchema = z.object({
  schemaVersion,
  task: z.string(),
  lifecycleStage: z.string().nullable(),
  normalizedEngineVersion: z.string().nullable(),
  expandedTerms: stringArray,
  candidates: z.array(z.object({
    route: routeSchema,
    score: z.number().int(),
    confidence: z.enum(["high", "medium", "low"]),
    matchedTerms: stringArray,
    rationale: z.string(),
    source: z.string(),
    primary: z.object({ id: z.string(), title: z.string(), path: z.string() }),
    companions: z.array(z.object({ id: z.string(), title: z.string(), path: z.string() })),
  })),
  suggestedPlanInput: z.object({
    task: z.string(),
    primaryReference: z.string(),
    companionReferences: stringArray,
    engineVersion: z.string().optional(),
  }).optional(),
  warnings: stringArray,
});

export const searchOutputSchema = z.object({
  schemaVersion,
  query: z.string(),
  expandedTerms: stringArray,
  results: z.array(z.object({
    score: z.number(),
    referenceId: z.string(),
    sourcePath: z.string(),
    sectionId: z.string().optional(),
    contentType: z.enum(["heading", "prose", "checklist", "code", "route"]),
    title: z.string(),
    snippet: z.string(),
    lineStart: z.number().int(),
    lineEnd: z.number().int(),
    matchedTerms: stringArray,
  })),
  total: z.number().int(),
  nextOffset: z.number().int().optional(),
  searchMode: z.literal("lexical_with_aliases"),
});

export const referenceOutputSchema = z.object({
  schemaVersion,
  referenceId: z.string(),
  title: z.string(),
  path: z.string(),
  part: z.enum(["overview", "checklist", "full", "section"]),
  content: z.string(),
  lineStart: z.number().int(),
  lineEnd: z.number().int(),
  truncated: z.boolean(),
  maxChars: z.number().int(),
  contentHash: z.string(),
  sections: z.array(sectionSummarySchema),
  checklist: z.array(acceptanceItemSchema),
  related: z.array(z.object({
    id: z.string(),
    title: z.string(),
    path: z.string(),
  })),
});

export const versionInfoOutputSchema = z.object({
  schemaVersion,
  release: releaseSchema,
  requestedEngineVersion: z.string().nullable(),
  documentationRange: z.object({
    min: z.string(),
    max: z.string(),
    source: z.string(),
    requestedWithinRange: z.boolean().nullable(),
  }),
  capabilities: z.array(capabilitySchema.extend({
    supported: z.boolean().nullable(),
    status: z.enum(["supported", "below_minimum", "version_sensitive", "unknown"]),
    message: z.string(),
  })),
  validationEvidence: z.array(validationEvidenceSchema),
  requestedVersionEvidence: z.array(validationEvidenceSchema),
  validationSummary: z.object({
    reportedEngineVersions: stringArray,
    verifiedEngineVersions: stringArray,
    note: z.string(),
  }),
  limitations: stringArray,
  warnings: stringArray,
});

const staticFindingSchema = z.object({
  ruleId: z.string(),
  status: z.enum(["pass", "fail", "warn", "info"]),
  confidence: z.enum(["definite", "documented", "heuristic"]),
  file: z.string().optional(),
  line: z.number().int().optional(),
  message: z.string(),
  evidence: z.string().optional(),
});

export const staticAuditOutputSchema = z.object({
  schemaVersion,
  projectRoot: z.string(),
  findings: z.array(staticFindingSchema),
  summary: z.object({
    pass: z.number().int(),
    fail: z.number().int(),
    warn: z.number().int(),
    info: z.number().int(),
  }),
  pageSummary: z.object({
    pass: z.number().int(),
    fail: z.number().int(),
    warn: z.number().int(),
    info: z.number().int(),
  }),
  totalFindings: z.number().int(),
  returnedFindingCount: z.number().int(),
  nextOffset: z.number().int().optional(),
  resultFingerprint: z.string(),
  resultTruncation: z.object({
    characterLimitReached: z.boolean(),
    pageSize: z.number().int(),
  }),
  omittedFindingCount: z.number().int(),
  omittedByStatus: z.object({
    pass: z.number().int(),
    fail: z.number().int(),
    warn: z.number().int(),
    info: z.number().int(),
  }),
  coverage: z.object({
    filesScanned: z.number().int(),
    filesSkipped: z.number().int(),
    truncated: z.boolean(),
    resultLimitReached: z.boolean(),
  }),
  stats: z.object({
    filesScanned: z.number().int(),
    filesSkipped: z.number().int(),
    truncated: z.boolean(),
  }),
  execution: z.object({
    godotInvoked: z.literal(false),
    testsRun: z.literal(false),
    reason: z.string(),
  }),
  limitations: stringArray,
});

export const acceptancePlanOutputSchema = z.object({
  schemaVersion,
  task: z.string(),
  lifecycleStage: z.string(),
  engineVersion: z.string().nullable(),
  risk: z.enum(["low", "medium", "high"]),
  validationDepth: acceptanceMethod,
  references: z.array(z.object({
    id: z.string(),
    role: z.enum(["workflow", "primary", "companion"]),
    contentHash: z.string(),
  })),
  requestedCompanionReferences: stringArray.nullable(),
  versionWarnings: stringArray,
  acceptanceItems: z.array(acceptanceItemSchema.extend({
    source: z.string(),
    applicability: z.enum(["required", "conditional", "needs_review"]),
    status: z.literal("pending"),
    requiredForValidationDepth: acceptanceMethod,
    plannedOrder: z.number().int(),
  })),
  staticPrechecks: z.array(staticFindingSchema).optional(),
  preflight: z.object({
    summary: z.object({
      pass: z.number().int(),
      fail: z.number().int(),
      warn: z.number().int(),
      info: z.number().int(),
    }),
    coverage: z.object({
      filesScanned: z.number().int(),
      filesSkipped: z.number().int(),
      truncated: z.boolean(),
      resultLimitReached: z.boolean(),
    }),
    resultFingerprint: z.string(),
    totalFindings: z.number().int(),
    returnedFindingCount: z.number().int(),
    omittedFindingCount: z.number().int(),
    nextOffset: z.number().int().optional(),
    resultTruncation: z.object({
      characterLimitReached: z.boolean(),
      pageSize: z.number().int(),
    }),
    limitations: stringArray,
  }).optional(),
  execution: z.object({
    testsRun: z.literal(false),
    godotInvoked: z.literal(false),
    reason: z.string(),
  }),
  limitations: stringArray,
});

export const acceptancePlanInputSchema = acceptancePlanOutputSchema
  .omit({ schemaVersion: true })
  .extend({ schemaVersion: schemaVersion.optional(), lifecycleStage: z.string().optional() });

export const acceptanceEvidenceSchema = z.object({
  itemId: z.string().min(1).max(200),
  status: z.enum(["passed", "failed", "blocked", "not_run", "not_applicable"]),
  summary: z.string().max(2_000).optional(),
  evidence: z.string().max(8_000).optional(),
  command: z.string().max(4_000).optional(),
  exitCode: z.number().int().optional(),
  notes: z.string().max(4_000).optional(),
});

export const acceptanceEvaluationOutputSchema = z.object({
  schemaVersion,
  planFingerprint: z.string(),
  planCurrent: z.boolean(),
  overall: z.enum(["complete", "incomplete", "failed", "blocked"]),
  counts: z.object({
    passed: z.number().int(),
    failed: z.number().int(),
    blocked: z.number().int(),
    not_run: z.number().int(),
    not_applicable: z.number().int(),
    required: z.number().int(),
    conditional: z.number().int(),
    needs_review: z.number().int(),
  }),
  items: z.array(acceptanceItemSchema.extend({
    source: z.string(),
    applicability: z.enum(["required", "conditional", "needs_review"]),
    status: z.literal("pending"),
    requiredForValidationDepth: acceptanceMethod,
    plannedOrder: z.number().int(),
    evidenceStatus: z.enum(["passed", "failed", "blocked", "not_run", "not_applicable"]),
    evidenceSufficient: z.boolean(),
    evidence: acceptanceEvidenceSchema.nullable(),
  })),
  unmetRequiredItemIds: stringArray,
  waivedRequiredItemIds: stringArray,
  unresolvedConditionalItemIds: stringArray,
  missingEvidenceItemIds: stringArray,
  unknownEvidenceItemIds: stringArray,
  duplicateEvidenceItemIds: stringArray,
  warnings: stringArray,
  execution: z.object({
    testsRun: z.literal(false),
    godotInvoked: z.literal(false),
    reason: z.string(),
  }),
});

const generatedCodeSourceSchema = z.object({
  referenceId: z.string(),
  sectionId: z.string(),
  lineStart: z.number().int(),
  lineEnd: z.number().int(),
  contentHash: z.string(),
});

export const generatedCodeOutputSchema = z.object({
  schemaVersion,
  templateId: z.string(),
  title: z.string(),
  kind: z.enum(["gdscript", "scene", "shader", "test", "config", "document"]),
  code: z.string(),
  language: z.string(),
  source: generatedCodeSourceSchema,
  sources: z.array(generatedCodeSourceSchema),
  minimumVersion: z.string().nullable(),
  constraints: stringArray,
  dependencies: stringArray,
  acceptanceItemIds: stringArray,
  reviewStatus: z.enum(["reviewed", "needs_fix", "unverified"]),
  reviewWarning: z.string().optional(),
  written: z.literal(false),
});

export const godotDetectionOutputSchema = z.object({
  schemaVersion,
  project: z.object({
    configVersion: z.number().int().nullable(),
    minimumEngineVersion: z.string().nullable(),
    renderer: z.string().nullable(),
  }),
  engine: z.object({
    status: z.enum([
      "detected",
      "manual",
      "not_configured",
      "not_found",
      "invalid_output",
      "nonzero_exit",
      "timeout",
      "error",
    ]),
    source: z.enum(["configured_executable", "user_supplied", "none"]),
    exactVersion: z.string().nullable(),
    raw: z.string().nullable(),
    rawVersion: z.string().nullable(),
    normalizedVersion: z.string().nullable(),
    prerelease: z.boolean().nullable(),
    executablePath: z.string().nullable(),
    probeArgv: z.array(z.string()),
    godotInvoked: z.boolean(),
  }),
  versionInfo: versionInfoOutputSchema.omit({ schemaVersion: true }),
  projectCodeExecuted: z.literal(false),
  projectFilesWrittenByServer: z.literal(false),
  warnings: stringArray,
});

export const readProjectFileOutputSchema = z.object({
  schemaVersion,
  path: z.string(),
  lineStart: z.number().int(),
  lineEnd: z.number().int(),
  totalLines: z.number().int(),
  content: z.string(),
  truncated: z.boolean(),
  nextOffset: z.number().int().optional(),
  sourceContentHash: z.string(),
  contentHash: z.string(),
});

const writeFileResultSchema = z.object({
  path: z.string(),
  action: z.enum(["create", "overwrite", "unchanged"]),
  bytes: z.number().int(),
  sha256: z.string(),
  previousSha256: z.string().nullable(),
});

export const writeCodeOutputSchema = z.object({
  schemaVersion,
  root: z.string(),
  dryRun: z.boolean(),
  applied: z.boolean(),
  files: z.array(writeFileResultSchema),
  totalBytes: z.number().int(),
  warnings: stringArray,
});

export const createProjectOutputSchema = z.object({
  schemaVersion,
  projectRoot: z.string(),
  applied: z.boolean(),
  dryRun: z.boolean(),
  project: z.object({
    name: z.string(),
    engineVersion: z.string(),
    renderer: z.enum(["forward_plus", "mobile", "gl_compatibility"]),
    mainScene: z.string(),
  }),
  files: z.array(writeFileResultSchema),
  totalBytes: z.number().int(),
  nextSteps: stringArray,
  warnings: stringArray,
});

export const godotLaunchOutputSchema = z.object({
  schemaVersion,
  mode: z.enum(["editor", "game"]),
  launchEnabled: z.boolean(),
  launched: z.boolean(),
  dryRun: z.boolean(),
  pid: z.number().int().nullable(),
  executablePath: z.string(),
  projectRoot: z.string(),
  argv: stringArray,
  shell: z.literal(false),
  detached: z.literal(true),
  stdio: z.literal("ignore"),
  startupConfirmed: z.boolean(),
  runtimeVerified: z.literal(false),
  projectCodeMayExecute: z.literal(true),
  projectFilesMayBeWrittenByGodot: z.literal(true),
  warnings: stringArray,
});

const processSummarySchema = z.object({
  jobId: z.string(),
  pid: z.number().int(),
  mode: z.enum(["editor", "game"]),
  projectRoot: z.string(),
  executablePath: z.string(),
  startedAt: z.string(),
  status: z.enum(["running", "stopping", "exited", "stopped", "unknown"]),
  exitCode: z.number().int().nullable(),
  signal: z.string().nullable(),
  logPath: z.string(),
  logBytes: z.number().int(),
});

export const managedLaunchOutputSchema = z.object({
  schemaVersion,
  jobId: z.string().nullable(),
  logPath: z.string().nullable(),
  logCaptured: z.boolean(),
  mode: z.enum(["editor", "game"]),
  launchEnabled: z.boolean(),
  launched: z.boolean(),
  dryRun: z.boolean(),
  pid: z.number().int().nullable(),
  executablePath: z.string(),
  projectRoot: z.string(),
  argv: stringArray,
  shell: z.literal(false),
  detached: z.literal(true),
  stdio: z.literal("log-file"),
  startupConfirmed: z.boolean(),
  runtimeVerified: z.literal(false),
  projectCodeMayExecute: z.literal(true),
  projectFilesMayBeWrittenByGodot: z.literal(true),
  warnings: stringArray,
});

export const processStatusOutputSchema = z.object({
  schemaVersion,
  jobs: z.array(processSummarySchema),
});

export const processLogOutputSchema = z.object({
  schemaVersion,
  jobId: z.string(),
  logPath: z.string(),
  offset: z.number().int(),
  content: z.string(),
  totalChars: z.number().int(),
  truncated: z.boolean(),
  nextOffset: z.number().int().optional(),
});

export const stopProcessOutputSchema = z.object({
  schemaVersion,
  stopped: z.boolean(),
  status: z.enum(["running", "stopping", "exited", "stopped", "unknown"]),
  job: processSummarySchema,
});

export const validateProjectOutputSchema = z.object({
  schemaVersion,
  mode: z.enum(["import", "script"]),
  projectRoot: z.string(),
  executablePath: z.string(),
  argv: stringArray,
  exitCode: z.number().int().nullable(),
  signal: z.string().nullable(),
  timedOut: z.boolean(),
  durationMs: z.number().int(),
  success: z.boolean(),
  status: z.enum(["passed", "failed", "timeout", "error"]),
  validationLevel: z.enum(["import", "parse"]),
  scriptPath: z.string().nullable(),
  stdout: z.string(),
  stderr: z.string(),
  outputTruncated: z.boolean(),
  godotInvoked: z.literal(true),
  projectCodeMayExecute: z.literal(true),
  projectFilesMayBeWrittenByGodot: z.literal(true),
  warnings: stringArray,
});

export const runTestsOutputSchema = z.object({
  schemaVersion,
  runner: z.enum(["gdunit4", "custom"]),
  projectRoot: z.string(),
  executablePath: z.string(),
  argv: stringArray,
  testRoot: z.string().nullable(),
  scriptPath: z.string().nullable(),
  exitCode: z.number().int().nullable(),
  signal: z.string().nullable(),
  timedOut: z.boolean(),
  durationMs: z.number().int(),
  success: z.boolean(),
  status: z.enum(["passed", "failed", "timeout", "error"]),
  stdout: z.string(),
  stderr: z.string(),
  outputTruncated: z.boolean(),
  godotInvoked: z.literal(true),
  projectCodeExecuted: z.literal(true),
  warnings: stringArray,
});

const resourceGraphNodeSchema = z.object({
  path: z.string(),
  kind: z.enum(["config", "scene", "resource", "script", "shader", "missing", "other"]),
  exists: z.boolean(),
});

const resourceGraphEdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(["main_scene", "autoload", "ext_resource", "preload", "load", "export_file"]),
  file: z.string(),
  line: z.number().int(),
  exists: z.boolean(),
});

export const resourceGraphOutputSchema = z.object({
  schemaVersion,
  projectRoot: z.string(),
  roots: z.array(z.object({
    path: z.string(),
    kind: z.enum(["main_scene", "autoload"]),
  })),
  nodes: z.array(resourceGraphNodeSchema),
  edges: z.array(resourceGraphEdgeSchema),
  missing: z.array(z.object({
    path: z.string(),
    referencedBy: z.array(z.object({
      file: z.string(),
      line: z.number().int(),
      kind: z.enum(["main_scene", "autoload", "ext_resource", "preload", "load", "export_file"]),
    })),
  })),
  cycles: z.array(stringArray),
  stats: z.object({
    filesScanned: z.number().int(),
    nodeCount: z.number().int(),
    edgeCount: z.number().int(),
    missingCount: z.number().int(),
    cycleCount: z.number().int(),
    truncated: z.boolean(),
  }),
  warnings: stringArray,
  limitations: stringArray,
});

export const editFilesOutputSchema = z.object({
  schemaVersion,
  root: z.string(),
  dryRun: z.boolean(),
  applied: z.boolean(),
  operations: z.array(z.object({
    kind: z.enum(["write", "patch", "rename", "delete"]),
    path: z.string(),
    targetPath: z.string().optional(),
    action: z.enum(["create", "overwrite", "unchanged", "patch", "rename", "delete"]),
    bytes: z.number().int(),
    sha256: z.string(),
    previousSha256: z.string().nullable(),
  })),
  totalBytes: z.number().int(),
  warnings: stringArray,
});

const editorNodeSummarySchema = z.object({
  path: z.string(),
  name: z.string(),
  type: z.string(),
  childCount: z.number().int(),
  depth: z.number().int(),
});

export const editorStatusOutputSchema = z.object({
  schemaVersion,
  connected: z.boolean(),
  protocol: z.number().int().nullable(),
  editorVersion: z.string().nullable(),
  projectPath: z.string().nullable(),
  editedScenePath: z.string().nullable(),
  selectedNodePaths: stringArray,
  playing: z.boolean(),
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
});

export const editorSceneTreeOutputSchema = z.object({
  schemaVersion,
  scenePath: z.string(),
  rootName: z.string(),
  rootType: z.string(),
  nodes: z.array(editorNodeSummarySchema),
  truncated: z.boolean(),
  warnings: stringArray,
});

export const editorInspectNodeOutputSchema = z.object({
  schemaVersion,
  nodePath: z.string(),
  name: z.string(),
  type: z.string(),
  properties: z.array(z.object({
    name: z.string(),
    type: z.string(),
    value: z.string(),
  })),
  warnings: stringArray,
});

export const editorEditNodeOutputSchema = z.object({
  schemaVersion,
  operation: z.enum(["create", "set_property", "delete", "rename", "reparent", "duplicate"]),
  nodePath: z.string(),
  createdPath: z.string().optional(),
  warnings: stringArray,
});

export const editorUiOutputSchema = z.object({
  schemaVersion,
  operation: z.enum(["open_scene", "select_node", "save_scene", "play_scene", "stop_scene"]),
  applied: z.boolean(),
  message: z.string(),
  warnings: stringArray,
});

export const installEditorBridgeOutputSchema = z.object({
  schemaVersion,
  projectRoot: z.string(),
  applied: z.boolean(),
  dryRun: z.boolean(),
  pluginPath: z.string(),
  files: z.array(writeFileResultSchema),
  totalBytes: z.number().int(),
  nextSteps: stringArray,
  warnings: stringArray,
});

export const referenceResourceOutputSchema = z.object({
  schemaVersion,
  referenceId: z.string(),
  sectionId: z.string().nullable(),
  part: z.enum(["full", "section"]),
  title: z.string(),
  path: z.string(),
  lineStart: z.number().int(),
  lineEnd: z.number().int(),
  content: z.string(),
  truncated: z.literal(false),
  sourceContentHash: z.string(),
  contentHash: z.string(),
});
