# GodoMaster MCP

GodoMaster MCP 2.6.0 is the stdio server for the GodoMaster indie-game lifecycle knowledge base. It exposes 33 canonical references across eight lifecycle stages, deterministic knowledge search and stage-aware task routing, context detection, version gates, paginated static project inspection, stage-aware acceptance planning and evidence evaluation, curated code and Markdown document templates, and atomic in-memory index refresh to MCP clients.

The default configuration is read-only. With explicit opt-in switches it can also read project text, scaffold a minimal Godot project, write allowlisted code/text files inside a sandbox, and launch the configured Godot editor or game with fixed argv. It still does not run tests, perform imports, or provide arbitrary command execution, arbitrary argv, shell access, network services, or file deletion. Context detection can invoke an explicitly configured Godot executable with `--version` only, under the bounded probe rules below. It is a knowledge, static-analysis, and tightly scoped local authoring companion, not a general editor automation bridge.

## Requirements

- Node.js 22 or newer.
- A built `mcp/dist/index.js`.
- An existing canonical skill directory at `.claude/skills/godomaster/`.
- An MCP client that supports stdio servers.

## Access modes

The server supports four practical profiles:

| Mode | Configuration | Capabilities |
|------|---------------|--------------|
| Knowledge-only | Set `GODOMASTER_SKILL_ROOT` only | Catalog, routing, search, reference reads, version gates, templates, acceptance planning |
| Project-aware read-only | Also set `GODOMASTER_PROJECT_ROOT` | All knowledge capabilities plus project file reads, context detection, and static preflight |
| Project write mode | Also set `GODOMASTER_ENABLE_WRITES=1` | Adds controlled code writes and minimal Godot project scaffolding inside the project sandbox |
| Project launch mode | Also set `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` and `GODOMASTER_GODOT_PATH` | Adds editor/game launch with fixed argv only |

A project root is not required for knowledge, catalog, routing, version, template, or acceptance-evidence requests. Configure one only when the client needs to inspect or modify a specific Godot project. The write and launch switches require a project root; startup fails if either switch is set without one.

## Build

From the repository root:

```bash
cd mcp
npm ci
npm run build
```

Useful checks:

```bash
npm run check
npm pack --dry-run
```

`npm run check` runs TypeScript checking and the test suite. `npm pack --dry-run` verifies the package file set without publishing it. A dry-run is not an installation smoke test: release candidates must also be packed, installed in an isolated directory, and exercised over stdio following [the release checklist](../RELEASE_CHECKLIST.md).

## Client configuration

Start from the repository-root `.mcp.json.example`. Copy its `mcpServers.godomaster` entry into the MCP configuration used by your client, then replace both example paths with absolute paths on your machine.

```json
{
  "mcpServers": {
    "godomaster": {
      "command": "node",
      "args": [
        "C:/absolute/path/to/GodoMaster/mcp/dist/index.js"
      ],
      "env": {
        "GODOMASTER_SKILL_ROOT": "C:/absolute/path/to/GodoMaster/.claude/skills/godomaster",
        "GODOMASTER_PROJECT_ROOT": "C:/absolute/path/to/your/GodotProject",
        "GODOMASTER_GODOT_PATH": "C:/absolute/path/to/Godot/bin/Godot.exe",
        "GODOMASTER_ENABLE_WRITES": "0",
        "GODOMASTER_ENABLE_PROCESS_LAUNCH": "0"
      }
    }
  }
}
```

Configuration rules:

- `command` must be `node` for this MVP.
- `args[0]` must be the absolute path to the built `mcp/dist/index.js` file.
- `GODOMASTER_SKILL_ROOT` should point to the canonical `.claude/skills/godomaster` directory containing `SKILL.md`, `lifecycle.json`, and `references/`, not a copied or generated mirror.
- `GODOMASTER_GODOT_PATH` is optional and must be an absolute path to an existing regular file outside the project root. Delete the placeholder key when unnecessary. It enables only the bounded `--version` probe described below; it does not authorize project execution or weaken filesystem sandboxing.
- `GODOMASTER_PROJECT_ROOT` fixes the default project root and acts as the sandbox boundary for reads, writes, and launches. Explicit tool `projectRoot` values must stay inside it.
- `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1` explicitly permits tool inputs to select a project root outside `GODOMASTER_PROJECT_ROOT`; it is disabled by default.
- If neither `GODOMASTER_PROJECT_ROOT` nor `CLAUDE_PROJECT_DIR` is set, explicit project roots are rejected. Set `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1` only when unrestricted per-call roots are intentional. Write and launch switches still require a configured project root.
- `GODOMASTER_ENABLE_WRITES=1` enables `godomaster_create_project` and `godomaster_write_code`. Any other value, including `true`, leaves writes disabled.
- `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` enables `godomaster_launch_project`. Any other value leaves launch disabled.
- Windows UNC and device namespace project roots are rejected.
- Use forward slashes in JSON paths, or escape Windows backslashes correctly.
- The repository intentionally does not include an active `.mcp.json`. Copying or merging the example is a deliberate per-user action.
- The Claude plugin marketplace installation does not automatically install, configure, or enable this MCP server.

If `GODOMASTER_SKILL_ROOT` is omitted, the server can resolve the canonical directory relative to its build output. Setting it explicitly is recommended for installed or relocated checkouts.

### Optional environment variables

| Variable | Purpose |
|----------|---------|
| `GODOMASTER_SKILL_ROOT` | Absolute path to the canonical GodoMaster skill directory. |
| `GODOMASTER_GODOT_PATH` | Optional absolute path to an existing regular Godot executable outside the project root. Default: unset; no PATH lookup is performed. |
| `GODOMASTER_PROJECT_ROOT` | Default absolute Godot project root and sandbox boundary for static inspection. |
| `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE` | Set to `1` to allow explicit project roots outside the configured sandbox. Default: disabled. |
| `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT` | Set to `1` to allow explicit project roots when no sandbox root is configured. Default: disabled. |
| `GODOMASTER_ENABLE_WRITES` | Set to `1` to enable controlled project scaffolding and code writing. Default: disabled. Requires a configured project root. |
| `GODOMASTER_ENABLE_PROCESS_LAUNCH` | Set to `1` to enable `godomaster_launch_project`. Default: disabled. Requires a configured project root and `GODOMASTER_GODOT_PATH`. |
| `CLAUDE_PLUGIN_ROOT` | Fallback plugin root used to locate `.claude/skills/godomaster`. |
| `CLAUDE_PROJECT_DIR` | Fallback project root when `GODOMASTER_PROJECT_ROOT` is not set. |

A project root is not required for knowledge, catalog, routing, version, template, or acceptance-evidence requests. Filesystem tools require either a configured root or the explicit unconfigured-root opt-in; write and launch tools always require a configured root.

## Transport and lifecycle

The MVP uses MCP over stdio only. The MCP client starts the process, sends JSON-RPC on stdin, and reads responses on stdout. Diagnostic output is written to stderr.

Do not run `node dist/index.js` as an interactive command expecting a prompt; it waits for an MCP client. Stop the server by closing the MCP client or sending its shutdown signal.

The canonical index is built when the server starts. `lifecycle.json`, references, templates, and search aliases are stored in one immutable snapshot, so catalog, routing, search, generation, and resources never mix old content with new metadata. Required assets fail closed: missing, malformed, or schema-invalid lifecycle, template, or alias data fails startup or refresh instead of publishing a degraded snapshot. After canonical content changes, call `godomaster_refresh_index` to atomically publish a new snapshot. A failed refresh keeps the previous snapshot active. Until a successful refresh, catalog reports `freshness.stale: true` and all tools continue serving the complete previous snapshot. Restarting the MCP process is also supported.

## Tools

Read-only knowledge, analysis, and file-reading tools are annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`. `godomaster_create_project` and `godomaster_write_code` are annotated non-read-only, destructive, non-idempotent, and closed-world. `godomaster_launch_project` is non-read-only, destructive, non-idempotent, and open-world because it starts an external local process.

| Tool | Purpose | Important inputs |
|-------|---------|------------------|
| `godomaster_catalog` | List lifecycle stages, references, routes, capabilities, templates, and index statistics without loading full documents. | `domain`, `lifecycleStage`, `includeSections` |
| `godomaster_route_task` | Rank canonical routes for a task and lifecycle stage, and return ready-to-use acceptance-plan input. | `task`, `limit`, `engineVersion`, `lifecycleStage` |
| `godomaster_search_knowledge` | Search canonical references with deterministic lexical matching and Chinese/English alias expansion. | `query`, `referenceIds` (up to 64), `contentTypes`, `limit`, `offset` |
| `godomaster_get_reference` | Read a reference overview, checklist, section, or full document with source hashes and line numbers. | `referenceId`, `sectionId`, `part`, `includeRelated`, `maxChars` |
| `godomaster_get_version_info` | Return release metadata, documented Godot range, version gates, and reported validation evidence. | `engineVersion`, `capability` |
| `godomaster_detect_godot` | Detect project configuration and version context read-only. It does not launch the Godot editor or a project. | `projectRoot`, `engineVersion` |
| `godomaster_inspect_project_static` | Perform read-only, paginated and filterable static checks on a Godot project. | `projectRoot`, `engineVersion`, `offset`, `limit`, `status`, `ruleId`, `file`, `confidence`, `includePasses` |
| `godomaster_read_project_file` | Read a UTF-8 text file inside the project root with line pagination, truncation metadata, and SHA-256 hashes. | `projectRoot`, `path`, `offset`, `limit`, `maxChars` |
| `godomaster_plan_acceptance` | Build a stage-aware acceptance plan from canonical checklists, optionally with static preflight. All items remain pending. | `task`, `primaryReference`, `companionReferences`, `engineVersion`, `projectRoot`, `risk`, `validationDepth` |
| `godomaster_evaluate_acceptance` | Evaluate user-supplied evidence against a plan without running commands or Godot. Supports `not_applicable` with rationale. | `plan`, `evidence` |
| `godomaster_generate_code` | Return a curated canonical code or Markdown document template with source, constraints, dependencies, and acceptance items. No files are written. | `templateId` |
| `godomaster_create_project` | Scaffold a minimal Godot 4.3–4.6 project into an empty or nonexistent directory inside the sandbox. Requires writes. | `projectRoot`, `projectName`, `renderer`, `engineVersion`, `dryRun` |
| `godomaster_write_code` | Create or overwrite allowlisted text/code files inside the project sandbox with hash protection, atomic batch rollback, and dry-run. Requires writes. | `projectRoot`, `files` (`path`, `content`, `expectedSha256?`), `dryRun` |
| `godomaster_launch_project` | Launch the configured Godot executable in editor or game mode with fixed argv. Requires process launch. | `projectRoot`, `mode`, `dryRun` |
| `godomaster_refresh_index` | Atomically rebuild the in-memory canonical index after reference, template, or alias changes. No files are written. | none |

### Typical workflow

1. Call `godomaster_route_task` with the task and optional lifecycle stage to identify the primary route, companion references, and acceptance-plan input.
2. Read the selected reference through `godomaster_get_reference` using `overview`, `checklist`, or a specific `section`; request `full` only when necessary.
3. Use `godomaster_generate_code` when a canonical starter template is useful. It returns content and constraints but writes no files.
4. In project-aware mode, run `godomaster_inspect_project_static` for a read-only preflight and `godomaster_read_project_file` to capture the `sourceContentHash` of files you intend to change.
5. With writes enabled, call `godomaster_write_code` with matching `expectedSha256` values for existing files, or `godomaster_create_project` to scaffold an empty project directory. Use `dryRun` to preview either operation.
6. Call `godomaster_plan_acceptance` to build the stage-aware checklist. Run parser, test, runtime, export, visual, and human reviews outside the server.
7. Submit the resulting evidence to `godomaster_evaluate_acceptance` for a deterministic passed, failed, not-run, and blocked report.
8. With launch enabled, `godomaster_launch_project` starts the configured Godot editor or game with fixed argv. Startup confirmation is not runtime verification.

The server is a knowledge, static-analysis, and tightly scoped authoring companion. It does not execute the plan, run tests, or turn evidence into verification on its own; launch does start the real Godot process, which may execute project code.

`godomaster_route_task` uses the same deterministic Chinese/English alias expansion as knowledge search and returns `expandedTerms` so clients can see why a route matched.

Every successful tool call returns `schemaVersion: 1`, `structuredContent` that conforms to the tool's advertised concrete output schema, and a text content item containing the same JSON payload for clients that do not consume structured output. Invalid input, unknown references/templates, missing project roots, disabled gates, write conflicts, and rejected paths return `isError: true` with a JSON text payload containing `schemaVersion`, `error.code`, `error.message`, `error.retryable`, and optional safe `error.details`. Error responses do not fabricate success `structuredContent`. Stable error codes are `INVALID_INPUT`, `UNKNOWN_REFERENCE`, `UNKNOWN_TEMPLATE`, `PATH_FORBIDDEN`, `NOT_FOUND`, `IO_ERROR`, `PROJECT_ROOT_REQUIRED`, `PROJECT_ROOT_NOT_ALLOWED`, `WRITES_DISABLED`, `WRITE_CONFLICT`, `WRITE_LIMIT_EXCEEDED`, `WRITE_ROLLBACK_FAILED`, `PROCESS_LAUNCH_DISABLED`, `PROCESS_START_FAILED`, and `INTERNAL_ERROR`.

### Write and launch boundary

`godomaster_read_project_file` is read-only and accepts project-relative paths (or `res://` paths), returning line ranges, total lines, truncation state, `sourceContentHash` for the whole file, and `contentHash` for the returned slice. Use the source hash as `expectedSha256` when overwriting.

`godomaster_write_code` supports 1–20 files per call. Paths must be relative; absolute paths, `..`, UNC/device paths, symbolic-link components, blocked segments (`.git`, `.godot`, `node_modules`, `.claude`, `.github`, `.gitlab`, `.vscode`, `.idea`, `.godomaster`, `.ssh`, `.gnupg`, `.env*`, secret-like names), and Windows reserved names are rejected. Allowed extensions are `.gd`, `.tscn`, `.tres`, `.gdshader`, `.shader`, `.cfg`, `.godot`, `.json`, `.md`, `.txt`, plus `.gitignore`. Limits are 512 KiB per file, 20 files and 2 MiB per batch. New files are created atomically with a temporary file and rename; existing files require a matching `expectedSha256`; any failure rolls back files already written in the batch and removes directories created by the transaction. `dryRun` returns the planned actions, sizes, and hashes without touching disk.

`godomaster_create_project` requires the configured sandbox root. Its target must be an existing empty directory or a nonexistent path whose parent exists inside the sandbox. It writes `project.godot`, `.gitignore`, `scenes/main.tscn`, `scripts/main.gd`, and `README.md` for Godot 4.3–4.6 with the selected Forward+, Mobile, or GL Compatibility renderer. It does not download assets, invoke Godot, or run generated scripts.

`godomaster_launch_project` requires `GODOMASTER_ENABLE_PROCESS_LAUNCH=1`, a configured project root, `GODOMASTER_GODOT_PATH`, and an existing `project.godot`. The executable must be an absolute regular file outside the project root; Windows `.bat`, `.cmd`, and `.ps1` wrappers are rejected. Fixed argv is `["--path", projectRoot, "--editor"]` for editor mode and `["--path", projectRoot]` for game mode, with `shell: false`, `detached: true`, `stdio: "ignore"`, and a minimal allowlisted environment. `dryRun` validates and returns argv without spawning. A non-dry launch reports only startup confirmation (`runtimeVerified: false`); the process may execute project code and write Godot-managed files.

Generated code templates are GDScript-oriented; generated lifecycle templates use Markdown and an HTML source comment. Both include canonical source locations, constraints, dependencies, and acceptance items. They are starting points, not proof that a target project parses, ships, or satisfies its market or legal obligations.

`godomaster_plan_acceptance` records the primary reference's lifecycle stage and uses stage-aware default review depth: market review for concept, design review for design, production review for production, release readiness for release, analytics review for live operations, and legal review for governance. It keeps every checklist item, marks `requiredForValidationDepth`, and assigns `plannedOrder` so clients can sequence work without silently dropping checks. When `projectRoot` is supplied for a technical stage, the plan includes fail/warn `staticPrechecks` plus `preflight` summary, coverage, total/returned/omitted counts, continuation offset, truncation metadata, limitations, and result fingerprint. Prechecks are inputs for review, not automatic acceptance passes.

`godomaster_evaluate_acceptance` consumes a complete plan and evidence entries keyed by acceptance item ID. It reconstructs the canonical plan from the loaded references and rejects deleted, reordered, or rewritten acceptance items as stale. It returns a plan fingerprint, canonical freshness, per-item evidence status, required/conditional/not-applicable counts, unmet required items, waived required items, unresolved conditional items, missing evidence, and an overall `complete | incomplete | failed | blocked` result. `not_applicable` requires a summary, evidence reference, command, or note explaining why; a required item is waived only when that rationale is present. A `passed` item without such evidence is not considered complete. Any failed item produces `failed`, any blocked item prevents completion, and unresolved conditional items produce `incomplete`. The tool never executes the supplied command.

### Static result pagination

Static findings are sorted deterministically by severity, normalized file path, line, rule ID, and evidence. Use `offset` and `limit` to page through results; `nextOffset` appears when more findings are available. Filters apply before pagination and summary calculation. `summary` describes the full filtered set, `pageSummary` describes the returned page, and `omittedByStatus` describes findings not returned in the current call. `resultFingerprint` combines scanned-file hashes, active filters, normalized engine input, and canonical version-rule data; compare it between pages to detect project, filter, or rule changes. The 24,000-character page budget is reported through `resultTruncation.characterLimitReached` rather than a synthetic audit finding. An individually oversized finding is skipped and counted as omitted while pagination advances, preventing empty-page loops.

### Context detection boundary

`godomaster_detect_godot` reads the selected project's `project.godot` and reports `configVersion`, `minimumEngineVersion`, and `renderer`, together with engine-version evidence and version-gate warnings. It does not start the editor, execute project scripts/scenes/shaders, import resources, run tests, or write project files. A missing `project.godot` produces warnings and null project fields rather than a fabricated detection result.

Engine detection has three modes:

- Supply `engineVersion` to use a manually reported version. No executable is invoked.
- Configure `GODOMASTER_GODOT_PATH` to probe an explicitly selected executable. It must be an absolute path resolving to a regular file outside the project root; a project-controlled binary inside the root is rejected. There is no implicit PATH search.
- Leave both unset to return `not_configured` without starting a process.

The executable probe is deliberately constrained: fixed argv `["--version"]`, `shell: false`, ignored stdin, a neutral filesystem-root working directory, a minimal environment, a 5-second timeout, and a 64 KiB combined output limit. Only a single parseable Godot version line is accepted. Stable no-patch, official, mono, Steam, and prerelease forms share one parser with version gates and static audit; unknown suffixes are rejected. Successful probes are cached by canonical executable path, size, and mtime; concurrent identical probes are coalesced. Responses expose `engine.godotInvoked`, `engine.probeArgv`, `engine.executablePath`, `projectCodeExecuted: false`, and `projectFilesWrittenByServer: false`.

Project-root containment, protected-path checks, symlink handling, and scan limits apply to detection exactly as they do to static inspection. Detection does not replace explicit version confirmation or engine validation.

### Static inspection scope

`godomaster_inspect_project_static` can report on items such as:

- `project.godot` presence and Godot 4 configuration version.
- Main scene and autoload references.
- Recommended `.gitignore` entries and export preset presence.
- Literal `preload`/`load`, `ResourceLoader.load(...)`, and `@export_file(...)` resource paths.
- Scene and resource `ext_resource` paths in `.tscn` and `.tres` files.
- Scene reachability from the configured main scene and autoloads for fog-shader renderer checks.
- Duplicate global `class_name` declarations.
- Known version-sensitive API usage.
- Fog shader and renderer compatibility.

These results are heuristic static findings. They do not prove that GDScript parses, a scene imports, a shader compiles, a test passes, a game runs, or an export succeeds. Output includes `coverage` with scan counts and truncation, full and per-page summaries, omitted counts by status, totals, continuation offsets, and a result fingerprint. Findings are retained by severity so omitted failures remain visible. Prefer `coverage`, `summary`, and `pageSummary` in new clients. The duplicate top-level `stats` object is deprecated and remains only for backward compatibility.

## Resources

Resources provide read-only URI-addressable access to indexed canonical content.

| Resource | URI | Format |
|----------|-----|--------|
| Lifecycle stages | `godomaster://lifecycle` | JSON |
| Catalog | `godomaster://catalog` | JSON |
| Version information | `godomaster://version` | JSON |
| Version gates | `godomaster://version-gates` | JSON |
| Reference overview | `godomaster://reference/{id}` | Markdown |
| Full reference | `godomaster://reference/{id}/full` | JSON |
| Reference section | `godomaster://reference/{id}/section/{sectionId}` | JSON |
| Acceptance checklist | `godomaster://checklists/{id}` | JSON |

Reference, full-reference, and checklist templates enumerate canonical reference IDs supported by the loaded skill index. The section template is URI-addressable but is not enumerated; use the catalog's section metadata or `godomaster_get_reference` to discover valid `sectionId` values. Full and section resources return `schemaVersion: 1` JSON with the reference ID, part, title, path, source line range, content hashes, and content. Full resources are complete and untruncated; the character cap on the `godomaster_get_reference` tool does not apply to them. Prefer overview or section reads for routine navigation and request `full` only when the whole document is needed.

## Prompts

The server registers workflow prompts that clients can insert into a conversation:

| Prompt | Purpose |
|--------|---------|
| `godomaster_intake` | Collect lifecycle, product, and technical context before planning or implementation. |
| `godomaster_implement_with_evidence` | Enforce Stage, Route, Produce, Validate, and Report with the required companion references. |
| `godomaster_review_change` | Review a supplied diff against version gates, canonical references, and acceptance criteria. |
| `godomaster_acceptance_report` | Produce an evidence-based report separating passed, failed, not run, and blocked items. |

Prompts return guidance text; they do not execute commands or modify files.

## Security boundary

The default configuration is intentionally read-only. Writes and process launch are separate, explicit opt-ins:

- With no switches set, no filesystem write APIs are used and no Godot editor or project is launched. The only permitted process is the explicitly configured, bounded `--version` detection probe.
- `GODOMASTER_ENABLE_WRITES=1` enables only the two write tools described above. Writes stay inside `GODOMASTER_PROJECT_ROOT`/`CLAUDE_PROJECT_DIR`; there is no delete API, no arbitrary binary write, and no write outside the configured sandbox.
- `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` enables only `godomaster_launch_project`. The executable must come from `GODOMASTER_GODOT_PATH`, be absolute, exist, be a regular file outside the project root, and not be a Windows script wrapper. Argv is fixed by mode; no caller-supplied arguments, environment overrides, shell, or PATH lookup are accepted.
- Launch is not an OS sandbox. Godot may execute `@tool` scripts, editor/import plugins, or game code and may write `.godot/` or user data. Treat the configured project and Godot binary as trusted local code.
- `GODOMASTER_GODOT_PATH` is optional for detection and required for launch; it must resolve outside the project root and does not bypass protected-path rules.
- No network requests are made by the server.
- Filesystem tools are fail-closed: configure `GODOMASTER_PROJECT_ROOT` or `CLAUDE_PROJECT_DIR`, or explicitly set `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`. Overriding a configured boundary requires `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`. Write and launch switches always require a configured root, regardless of the unconfigured-root opt-in.
- Windows UNC and device namespace project roots are rejected.
- Paths that escape the root are rejected.
- `.git`, `.godot`, `node_modules`, `.env*`, and the additional write-blocked segments are blocked case-insensitively on every platform, including when selected as a project root.
- Symbolic links and binary files are skipped during project scans; write paths reject symbolic-link components.
- Scan limits cap project inspection at 2,000 files and 1 MiB per file. Search returns at most 20 results per call, reference reads are capped at 30,000 characters, and static findings are paginated at up to 500 items with an approximate 24,000-character serialized budget per page. Write limits are 512 KiB per file and 20 files/2 MiB per batch.

The server can still read any text file allowed by those rules inside the project root, and with writes enabled it can replace allowlisted text files in that root. Point `GODOMASTER_PROJECT_ROOT` only at projects you intend to expose, and enable writes or launch only for trusted projects.

## Validation and evidence

A successful MCP response is not Godot validation. Use the acceptance plan to decide which checks are required, then run the appropriate parser, unit, scene, runtime, visual, export, or performance checks separately. Lifecycle-stage reviews such as design, market, legal, community, analytics, and release-readiness also require the named human evidence and approvals. Pass the resulting evidence to `godomaster_evaluate_acceptance` for a deterministic report; the evaluation itself does not run or verify the evidence. A write, scaffold, or process start is not acceptance evidence; launch confirmation only proves the process started.

When reporting results, distinguish:

- passed checks with evidence;
- failed checks with logs;
- checks not run;
- checks blocked by missing tools or access.

## Troubleshooting

- **Server does not start:** verify Node.js 22+, run `npm run build`, and confirm the absolute `dist/index.js` path exists.
- **Skill root error:** verify `GODOMASTER_SKILL_ROOT` points to the directory containing `SKILL.md` and `references/`.
- **Project root error:** set `GODOMASTER_PROJECT_ROOT` or `CLAUDE_PROJECT_DIR`; if unrestricted per-call roots are intentional, set `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`.
- **Canonical edits are not visible:** call `godomaster_refresh_index`, then compare the catalog index hash and `freshness.stale`; restarting the MCP process is also supported.
- **Static findings seem incomplete:** check `coverage` (not the deprecated `stats`) and the documented limitations; dynamic paths, blocked directories, large files, and truncation can reduce coverage.
- **Write or launch rejected:** check that `GODOMASTER_ENABLE_WRITES=1` or `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` is set exactly, that `GODOMASTER_PROJECT_ROOT` is configured, and (for launch) that `GODOMASTER_GODOT_PATH` points to an absolute executable outside the project root.
- **Write conflict:** read the file with `godomaster_read_project_file` and pass its `sourceContentHash` as `expectedSha256`; do not retry an overwrite without the current hash.
- **Client cannot see the server:** confirm the client configuration was reloaded after adding the `mcpServers` entry.

## Scope and limitations

- Lifecycle references provide general workflow guidance. They do not provide live market data, sales forecasts, or professional legal, tax, or financial advice.
- The server does not execute marketing, community, support, backend, payment, or storefront operations.
- C# is not an equivalent content track; code templates and static audit are GDScript-oriented.
- Console porting and platform certification are outside the current export documentation.
- Static inspection, acceptance evaluation, and lifecycle routing are read-only prechecks. Write and launch results are sandboxed local operations, not Godot validation. None replace parser, import, runtime, test, export, playtest, legal, or platform review evidence.

## License

MIT. See [LICENSE](LICENSE).
