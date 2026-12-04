export interface ValidationEvidence {
  engineVersion: string;
  scope: string;
  evidenceType: "release_note" | "test_run" | "ci_job" | "manual_report";
  source: string;
  status: "reported" | "verified";
}

export interface ReleaseInfo {
  name: string;
  version: string;
  source: string;
  documentationRange: {
    min: string;
    max: string;
    source: string;
  };
  validationEvidence: ValidationEvidence[];
  limitations: string[];
}

export interface RouteInfo {
  task: string;
  primary: string;
  companions: string[];
  sourceLine: number;
}

export interface CodeBlock {
  language: string;
  lineStart: number;
  lineEnd: number;
  content: string;
  contentHash: string;
}

export interface Section {
  id: string;
  heading: string;
  headingPath: string[];
  level: number;
  lineStart: number;
  lineEnd: number;
  excerpt: string;
  codeBlocks: CodeBlock[];
}

export type AcceptanceMethod =
  | "document_review"
  | "static_check"
  | "parser"
  | "unit"
  | "scene"
  | "runtime"
  | "visual"
  | "export"
  | "performance";

export interface AcceptanceItem {
  id: string;
  text: string;
  sourceLine: number;
  condition: string | null;
  method: AcceptanceMethod;
  automation: "candidate" | "manual_only";
  evidenceRequired: string;
}

export interface ReferenceDoc {
  id: string;
  order: number;
  path: string;
  title: string;
  description: string;
  route: RouteInfo | null;
  sections: Section[];
  checklist: AcceptanceItem[];
  related: string[];
  lineCount: number;
  contentHash: string;
  content: string;
}

export interface Capability {
  id: string;
  label: string;
  rawMinimum: string;
  minimumVersion: string | null;
  fallback: string;
  verificationRequired: string;
  sourceLine: number;
}

export interface ReviewedCodeTemplate extends CodeTemplate {
  reviewer: string;
  reviewedAt: string;
  reviewedSourceHash: string | string[];
}

export interface SearchAliases {
  version: number;
  aliases: Record<string, string[]>;
}

export interface SkillIndex {
  release: ReleaseInfo;
  references: ReferenceDoc[];
  routes: RouteInfo[];
  capabilities: Capability[];
  templates: ReviewedCodeTemplate[];
  searchAliases: SearchAliases;
  freshness: {
    builtAt: string;
    sourceFileCount: number;
    sourceFingerprint: string;
  };
  warnings: string[];
  stats: {
    referenceCount: number;
    checklistItemCount: number;
    codeBlockCount: number;
    indexHash: string;
  };
}

export interface SearchResult {
  score: number;
  referenceId: string;
  sourcePath: string;
  sectionId?: string;
  contentType: "heading" | "prose" | "checklist" | "code" | "route";
  title: string;
  snippet: string;
  lineStart: number;
  lineEnd: number;
  matchedTerms: string[];
}

export interface SearchOutput {
  query: string;
  expandedTerms: string[];
  results: SearchResult[];
  total: number;
  nextOffset?: number;
  searchMode: "lexical_with_aliases";
}

export interface StaticFinding {
  ruleId: string;
  status: "pass" | "fail" | "warn" | "info";
  confidence: "definite" | "documented" | "heuristic";
  file?: string;
  line?: number;
  message: string;
  evidence?: string;
}

export interface StaticAuditOutput {
  projectRoot: string;
  findings: StaticFinding[];
  summary: {
    pass: number;
    fail: number;
    warn: number;
    info: number;
  };
  omittedFindingCount: number;
  omittedByStatus: {
    pass: number;
    fail: number;
    warn: number;
    info: number;
  };
  coverage: {
    filesScanned: number;
    filesSkipped: number;
    truncated: boolean;
    resultLimitReached: boolean;
  };
  stats: {
    filesScanned: number;
    filesSkipped: number;
    truncated: boolean;
  };
  execution: {
    godotInvoked: false;
    testsRun: false;
    reason: string;
  };
  limitations: string[];
}

export interface PlannedAcceptanceItem extends AcceptanceItem {
  source: string;
  applicability: "required" | "conditional" | "needs_review";
  status: "pending";
  requiredForValidationDepth: AcceptanceMethod;
  plannedOrder: number;
}

export interface AcceptancePlan {
  task: string;
  validationDepth: AcceptanceMethod;
  references: Array<{
    id: string;
    role: "workflow" | "primary" | "companion";
    contentHash: string;
  }>;
  versionWarnings: string[];
  acceptanceItems: PlannedAcceptanceItem[];
  staticPrechecks?: StaticFinding[];
  execution: {
    testsRun: false;
    godotInvoked: false;
    reason: string;
  };
  limitations: string[];
}

export interface CodeTemplate {
  id: string;
  title: string;
  kind: "gdscript" | "scene" | "shader" | "test" | "config";
  sourceReference: string;
  sourceSection: string;
  additionalSourceSections?: string[];
  includeAllCodeBlocks?: boolean;
  minimumVersion: string | null;
  constraints: string[];
  dependencies: string[];
  parameters: Array<{
    name: string;
    type: string;
    default?: string;
    description: string;
  }>;
  acceptanceItemIds: string[];
  reviewStatus: "reviewed" | "needs_fix" | "unverified";
}

export interface GeneratedCodeSource {
  referenceId: string;
  sectionId: string;
  lineStart: number;
  lineEnd: number;
  contentHash: string;
}

export interface GeneratedCode {
  templateId: string;
  title: string;
  kind: CodeTemplate["kind"];
  code: string;
  language: string;
  source: GeneratedCodeSource;
  sources: GeneratedCodeSource[];
  minimumVersion: string | null;
  constraints: string[];
  dependencies: string[];
  acceptanceItemIds: string[];
  reviewStatus: CodeTemplate["reviewStatus"];
  reviewWarning?: string;
  written: false;
}

export interface ReferenceResourceOutput {
  referenceId: string;
  sectionId: string | null;
  part: "full" | "section";
  title: string;
  path: string;
  lineStart: number;
  lineEnd: number;
  content: string;
  truncated: false;
  sourceContentHash: string;
  contentHash: string;
}
