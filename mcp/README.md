# GodoMaster MCP

GodoMaster MCP 2.8.0 is the stdio server for the GodoMaster indie-game lifecycle knowledge base. It exposes 33 canonical references across eight lifecycle stages, deterministic knowledge search and stage-aware task routing, context detection, version gates, paginated static project inspection, resource dependency graphs, stage-aware acceptance planning and evidence evaluation, curated code and Markdown document templates, and atomic in-memory index refresh to MCP clients.

The default configuration is read-only. With explicit opt-in switches it can also read project text, scaffold a minimal Godot project, write/patch/rename/delete allowlisted files inside a sandbox, run fixed-argument headless Godot validation and tests, operate a live Godot editor scene tree through a loopback editor bridge, launch the configured Godot editor or game with fixed argv, and inspect or stop the resulting processes. It still does not provide arbitrary command execution, arbitrary argv, shell access, network services, or directory deletion. Context detection can invoke an explicitly configured Godot executable with `--version` only, under the bounded probe rules below. It is a knowledge, static-analysis, and tightly scoped local authoring companion, not a general editor automation bridge.

## Requirements

- Node.js 22 or newer.
- A built `mcp/dist/index.js`.
- An existing canonical skill directory at `.claude/skills/godomaster/`.
- An MCP client that supports stdio servers.

## Access modes

The server supports six practical profiles:

| Mode | Configuration | Capabilities |
|------|---------------|--------------|
| Knowledge-only | Set `GODOMASTER_SKILL_ROOT` only | Catalog, routing, search, reference reads, version gates, templates, acceptance planning |
| Project-aware read-only | Also set `GODOMASTER_PROJECT_ROOT` | All knowledge capabilities plus project file reads, context detection, static preflight, resource dependency graph, and process status |
| Project write mode | Also set `GODOMASTER_ENABLE_WRITES=1` | Adds controlled writes, patch/rename/delete edits, and minimal Godot project scaffolding inside the project sandbox |
| Engine execution mode | Also set `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` and `GODOMASTER_GODOT_PATH` | Adds headless import validation and GdUnit4/custom test execution |
| Editor bridge mode | Also set `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` | Adds live scene-tree, node, Inspector, and basic editor UI operations |
| Project launch mode | Also set `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` and `GODOMASTER_GODOT_PATH` | Adds editor/game launch with PID, log, and stop management; fixed argv only |

A project root is not required for knowledge, catalog, routing, version, template, or acceptance-evidence requests. Configure one only when the client needs to inspect or modify a specific Godot project. The write, engine-execution, editor-bridge, and launch switches require a project root; startup fails if any switch is set without one.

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
        "GODOMASTER_ENABLE_PROCESS_LAUNCH": "0",
        "GODOMASTER_ENABLE_ENGINE_EXECUTION": "0",
        "GODOMASTER_ENABLE_EDITOR_BRIDGE": "0",
        "GODOMASTER_EDITOR_BRIDGE_HOST": "127.0.0.1",
        "GODOMASTER_EDITOR_BRIDGE_PORT": "9876"
      }
    }
  }
}
```

Configuration rules:

- `command` must be `node` for this MVP.
- `args[0]` must be the absolute path to the built `mcp/dist/index.js` file.
- `GODOMASTER_SKILL_ROOT` should point to the canonical `.claude/skills/godomaster` directory containing `SKILL.md`, `lifecycle.json`, and `references/`, not a copied or generated mirror.
- `GODOMASTER_GODOT_PATH` is optional and must be an absolute path to an existing regular file outside the project root. Delete the placeholder key when unnecessary. It enables the bounded `--version` probe and is required for engine execution or launch; configuring it alone does not enable those capabilities or weaken filesystem sandboxing.
- `GODOMASTER_PROJECT_ROOT` fixes the default project root and acts as the sandbox boundary for reads, writes, engine execution, and launches. Explicit tool `projectRoot` values must stay inside it.
- `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1` explicitly permits tool inputs to select a project root outside `GODOMASTER_PROJECT_ROOT`; it is disabled by default.
- If neither `GODOMASTER_PROJECT_ROOT` nor `CLAUDE_PROJECT_DIR` is set, explicit project roots are rejected. Set `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1` only when unrestricted per-call roots are intentional. Write, engine-execution, and launch switches still require a configured project root.
- `GODOMASTER_ENABLE_WRITES=1` enables `godomaster_create_project`, `godomaster_write_code`, and `godomaster_edit_project_files`. Any other value, including `true`, leaves writes disabled.
- `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` enables `godomaster_validate_project` and `godomaster_run_tests`. Any other value leaves engine execution disabled.
- `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` enables editor bridge tools. The bridge addon must be installed in the project and the editor must be restarted with the plugin enabled. `GODOMASTER_EDITOR_BRIDGE_HOST` must be loopback; `GODOMASTER_EDITOR_BRIDGE_PORT` defaults to 9876; optional `GODOMASTER_EDITOR_BRIDGE_TOKEN` must match the editor process environment.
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
| `GODOMASTER_PROJECT_ROOT` | Default absolute Godot project root and sandbox boundary for reads, writes, engine execution, and launches. |
| `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE` | Set to `1` to allow explicit project roots outside the configured sandbox. Default: disabled. |
| `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT` | Set to `1` to allow explicit project roots when no sandbox root is configured. Default: disabled. |
| `GODOMASTER_ENABLE_WRITES` | Set to `1` to enable controlled project scaffolding, writes, and edit operations. Default: disabled. Requires a configured project root. |
| `GODOMASTER_ENABLE_ENGINE_EXECUTION` | Set to `1` to enable `godomaster_validate_project` and `godomaster_run_tests`. Default: disabled. Requires a configured project root and `GODOMASTER_GODOT_PATH`. |
| `GODOMASTER_ENABLE_EDITOR_BRIDGE` | Set to `1` to enable live editor bridge tools. Default: disabled. Requires a configured project root and the installed editor addon. |
| `GODOMASTER_EDITOR_BRIDGE_HOST` | Loopback host for the editor bridge. Default: `127.0.0.1`. |
| `GODOMASTER_EDITOR_BRIDGE_PORT` | Loopback TCP port for the editor bridge. Default: `9876`. |
| `GODOMASTER_EDITOR_BRIDGE_TOKEN` | Optional shared token; must match the Godot editor process environment. Default: unset. |
| `GODOMASTER_ENABLE_PROCESS_LAUNCH` | Set to `1` to enable `godomaster_launch_project`. Default: disabled. Requires a configured project root and `GODOMASTER_GODOT_PATH`. |
| `CLAUDE_PLUGIN_ROOT` | Fallback plugin root used to locate `.claude/skills/godomaster`. |
| `CLAUDE_PROJECT_DIR` | Fallback project root when `GODOMASTER_PROJECT_ROOT` is not set. |

A project root is not required for knowledge, catalog, routing, version, template, or acceptance-evidence requests. Filesystem tools require either a configured root or the explicit unconfigured-root opt-in; write, engine-execution, and launch tools always require a configured root.

## Transport and lifecycle

The MVP uses MCP over stdio only. The MCP client starts the process, sends JSON-RPC on stdin, and reads responses on stdout. Diagnostic output is written to stderr.

Do not run `node dist/index.js` as an interactive command expecting a prompt; it waits for an MCP client. Stop the server by closing the MCP client or sending its shutdown signal.

The canonical index is built when the server starts. `lifecycle.json`, references, templates, and search aliases are stored in one immutable snapshot, so catalog, routing, search, generation, and resources never mix old content with new metadata. Required assets fail closed: missing, malformed, or schema-invalid lifecycle, template, or alias data fails startup or refresh instead of publishing a degraded snapshot. After canonical content changes, call `godomaster_refresh_index` to atomically publish a new snapshot. A failed refresh keeps the previous snapshot active. Until a successful refresh, catalog reports `freshness.stale: true` and all tools continue serving the complete previous snapshot. Restarting the MCP process is also supported.

## Tools

Read-only knowledge, analysis, and file-reading tools are annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`. `godomaster_create_project`, `godomaster_write_code`, `godomaster_edit_project_files`, `godomaster_editor_edit_node`, `godomaster_editor_ui`, and `godomaster_install_editor_bridge` are annotated non-read-only, destructive, non-idempotent, and closed-world. `godomaster_validate_project` and `godomaster_run_tests` are non-read-only, destructive, non-idempotent, and closed-world because they execute project code. `godomaster_stop_process` is non-read-only and destructive. `godomaster_launch_project` is non-read-only, destructive, non-idempotent, and open-world because it starts an external local process.

| Tool | Purpose | Important inputs |
|-------|---------|------------------|
| `godomaster_catalog` | List lifecycle stages, references, routes, capabilities, templates, and index statistics without loading full documents. | `domain`, `lifecycleStage`, `includeSections` |
| `godomaster_route_task` | Rank canonical routes for a task and lifecycle stage, and return ready-to-use acceptance-plan input. | `task`, `limit`, `engineVersion`, `lifecycleStage` |
| `godomaster_search_knowledge` | Search canonical references with deterministic lexical matching and Chinese/English alias expansion. | `query`, `referenceIds` (up to 64), `contentTypes`, `limit`, `offset` |
| `godomaster_get_reference` | Read a reference overview, checklist, section, or full document with source hashes and line numbers. | `referenceId`, `sectionId`, `part`, `includeRelated`, `maxChars` |
| `godomaster_get_version_info` | Return release metadata, documented Godot range, version gates, and reported validation evidence. | `engineVersion`, `capability` |
| `godomaster_detect_godot` | Detect project configuration and version context read-only. It does not launch the Godot editor or a project. | `projectRoot`, `engineVersion` |
| `godomaster_inspect_project_static` | Perform read-only, paginated and filterable static checks on a Godot project. | `projectRoot`, `engineVersion`, `offset`, `limit`, `status`, `ruleId`, `file`, `confidence`, `includePasses` |
| `godomaster_inspect_resource_graph` | Build a read-only dependency graph from scene/resource ext_resource declarations and GDScript load/preload literals, including missing paths and cycles. | `projectRoot`, `maxNodes`, `maxEdges` |
| `godomaster_read_project_file` | Read a UTF-8 text file inside the project root with line pagination, truncation metadata, and SHA-256 hashes. | `projectRoot`, `path`, `offset`, `limit`, `maxChars` |
| `godomaster_plan_acceptance` | Build a stage-aware acceptance plan from canonical checklists, optionally with static preflight. All items remain pending. | `task`, `primaryReference`, `companionReferences`, `engineVersion`, `projectRoot`, `risk`, `validationDepth` |
| `godomaster_evaluate_acceptance` | Evaluate user-supplied evidence against a plan without running commands or Godot. Supports `not_applicable` with rationale. | `plan`, `evidence` |
| `godomaster_generate_code` | Return a curated canonical code or Markdown document template with source, constraints, dependencies, and acceptance items. No files are written. | `templateId` |
| `godomaster_create_project` | Scaffold a minimal Godot 4.3–4.6 project into an empty or nonexistent directory inside the sandbox. Requires writes. | `projectRoot`, `projectName`, `renderer`, `engineVersion`, `dryRun` |
| `godomaster_write_code` | Create or overwrite allowlisted text/code files inside the project sandbox with hash protection, atomic batch rollback, and dry-run. Requires writes. | `projectRoot`, `files` (`path`, `content`, `expectedSha256?`), `dryRun` |
| `godomaster_edit_project_files` | Apply transactional write, exact-text patch, rename, or delete operations with hash protection; file-level only. Requires writes. | `projectRoot`, `operations` (`kind`, `path`, `content`/`replacements`/`to`, `expectedSha256`), `dryRun` |
| `godomaster_install_editor_bridge` | Write the bundled `godomaster_editor` addon into the project and enable it in `project.godot`. Requires writes. | `projectRoot`, `overwrite`, `dryRun` |
| `godomaster_editor_status` | Report editor bridge connection, version, current scene, selection, and playback state. | none |
| `godomaster_editor_scene_tree` | Read the live edited scene tree hierarchy. | `maxDepth`, `maxNodes` |
| `godomaster_editor_inspect_node` | Read Inspector-visible node properties and serialized values. | `nodePath`, `includeProperties` |
| `godomaster_editor_edit_node` | Create, delete, rename, reparent, duplicate, or set properties through editor undo/redo. Requires editor bridge. | `operation`, `nodePath`/`parentPath`, `type`, `property`, `value`, `name`, `newParentPath` |
| `godomaster_editor_ui` | Open a scene, select a node, save the scene, or request play/stop. Requires editor bridge. | `operation`, `scenePath`, `nodePath` |
| `godomaster_validate_project` | Run fixed-argument Godot headless import validation or single-script parse check with bounded output. Requires engine execution. | `projectRoot`, `mode`, `scriptPath`, `timeoutMs` |
| `godomaster_run_tests` | Run GdUnit4 or a custom test entrypoint through fixed-argument Godot headless execution. Requires engine execution. | `projectRoot`, `runner`, `testRoot`, `scriptPath`, `timeoutMs` |
| `godomaster_launch_project` | Launch the configured Godot executable in editor or game mode, capture logs, and return a job ID. Requires process launch. | `projectRoot`, `mode`, `dryRun` |
| `godomaster_get_process_status` | List MCP-started jobs or read one job by ID with PID, status, exit code, and log size. | `jobId` |
| `godomaster_read_process_log` | Read captured stdout/stderr for an MCP-started job with character pagination. | `jobId`, `offset`, `maxChars` |
| `godomaster_stop_process` | Send SIGTERM to an MCP-started job and wait briefly for exit. | `jobId`, `timeoutMs` |
| `godomaster_refresh_index` | Atomically rebuild the in-memory canonical index after reference, template, or alias changes. No files are written. | none |

### Typical workflow

1. Call `godomaster_route_task` with the task and optional lifecycle stage to identify the primary route, companion references, and acceptance-plan input.
2. Read the selected reference through `godomaster_get_reference` using `overview`, `checklist`, or a specific `section`; request `full` only when necessary.
3. Use `godomaster_generate_code` when a canonical starter template is useful. It returns content and constraints but writes no files.
4. In project-aware mode, run `godomaster_inspect_project_static` and `godomaster_inspect_resource_graph` for read-only preflight, then `godomaster_read_project_file` to capture the `sourceContentHash` of files you intend to change.
5. With writes enabled, call `godomaster_write_code` or `godomaster_edit_project_files` with matching `expectedSha256` values, or `godomaster_create_project` to scaffold an empty project directory. Use `dryRun` to preview.
6. Install the editor bridge with `godomaster_install_editor_bridge`, restart the Godot editor with the plugin enabled and the same token/port, then use `godomaster_editor_status`, `godomaster_editor_scene_tree`, `godomaster_editor_inspect_node`, `godomaster_editor_edit_node`, and `godomaster_editor_ui` on the live scene.
7. With engine execution enabled, call `godomaster_validate_project` for fixed headless import/parse checks and `godomaster_run_tests` for GdUnit4 or a custom entrypoint.
8. Call `godomaster_plan_acceptance` to build the stage-aware checklist. Run parser, test, runtime, export, visual, and human reviews outside the server.
9. Submit the resulting evidence to `godomaster_evaluate_acceptance` for a deterministic passed, failed, not-run, and blocked report.
10. With launch enabled, `godomaster_launch_project` starts the configured Godot editor or game with fixed argv and returns a job ID. Use `godomaster_get_process_status`, `godomaster_read_process_log`, and `godomaster_stop_process` for the jobs it creates.

The server is a knowledge, static-analysis, and tightly scoped local authoring companion. It does not execute the acceptance plan or turn evidence into verification on its own. Validation, tests, and launch do start real Godot processes, which may execute project code; exit 0 or startup confirmation is not a runtime, visual, playtest, or export guarantee.

`godomaster_route_task` uses the same deterministic Chinese/English alias expansion as knowledge search and returns `expandedTerms` so clients can see why a route matched.

Every successful tool call returns `schemaVersion: 1`, `structuredContent` that conforms to the tool's advertised concrete output schema, and a text content item containing the same JSON payload for clients that do not consume structured output. Invalid input, unknown references/templates, missing project roots, disabled gates, write conflicts, and rejected paths return `isError: true` with a JSON text payload containing `schemaVersion`, `error.code`, `error.message`, `error.retryable`, and optional safe `error.details`. Error responses do not fabricate success `structuredContent`. Stable error codes are `INVALID_INPUT`, `UNKNOWN_REFERENCE`, `UNKNOWN_TEMPLATE`, `PATH_FORBIDDEN`, `NOT_FOUND`, `IO_ERROR`, `PROJECT_ROOT_REQUIRED`, `PROJECT_ROOT_NOT_ALLOWED`, `WRITES_DISABLED`, `WRITE_CONFLICT`, `WRITE_LIMIT_EXCEEDED`, `WRITE_ROLLBACK_FAILED`, `PROCESS_LAUNCH_DISABLED`, `PROCESS_START_FAILED`, `ENGINE_EXECUTION_DISABLED`, `TEST_RUNNER_NOT_FOUND`, `EDITOR_BRIDGE_DISABLED`, `EDITOR_BRIDGE_UNAVAILABLE`, `EDITOR_BRIDGE_ERROR`, and `INTERNAL_ERROR`.

### Write, execution, and launch boundary

`godomaster_read_project_file` is read-only and accepts project-relative paths (or `res://` paths), returning line ranges, total lines, truncation state, `sourceContentHash` for the whole file, and `contentHash` for the returned slice. Use the source hash as `expectedSha256` when overwriting.

`godomaster_write_code` supports 1–20 files per call. Paths must be relative; absolute paths, `..`, UNC/device paths, symbolic-link components, blocked segments (`.git`, `.godot`, `node_modules`, `.claude`, `.github`, `.gitlab`, `.vscode`, `.idea`, `.godomaster`, `.ssh`, `.gnupg`, `.env*`, secret-like names), and Windows reserved names are rejected. Allowed extensions are `.gd`, `.tscn`, `.tres`, `.gdshader`, `.shader`, `.cfg`, `.godot`, `.json`, `.md`, `.txt`, plus `.gitignore`. Limits are 512 KiB per file, 20 files and 2 MiB per batch. New files are created atomically with a temporary file and rename; existing files require a matching `expectedSha256`; any failure rolls back files already written in the batch and removes directories created by the transaction. `dryRun` returns the planned actions, sizes, and hashes without touching disk.

`godomaster_create_project` requires the configured sandbox root. Its target must be an existing empty directory or a nonexistent path whose parent exists inside the sandbox. It writes `project.godot`, `.gitignore`, `scenes/main.tscn`, `scripts/main.gd`, and `README.md` for Godot 4.3–4.6 with the selected Forward+, Mobile, or GL Compatibility renderer. It does not download assets, invoke Godot, or run generated scripts.

`godomaster_edit_project_files` accepts up to 20 `write`, `patch`, `rename`, or `delete` operations. `write` follows the same allowlist and size rules as `godomaster_write_code`. `patch` applies exact-text replacements and requires `expectedSha256`; ambiguous anchors fail unless `replaceAll` is explicitly set. `rename` and `delete` are file-level only, require `expectedSha256`, and never accept directories. All operations are validated before mutation; rename/delete rollback is restored if a later write fails.

`godomaster_validate_project` requires `GODOMASTER_ENABLE_ENGINE_EXECUTION=1`. `mode: "import"` uses fixed argv `["--headless", "--path", projectRoot, "--editor", "--quit"]`; `mode: "script"` uses `["--headless", "--path", projectRoot, "--check-only", "--script", "res://..."]` for one project-relative `.gd` file. The server captures bounded stdout/stderr, exit code, timeout state, and duration. Import validation may execute `@tool` scripts or editor plugins and may write `.godot/`.

`godomaster_run_tests` uses fixed argv for GdUnit4 (`res://addons/gdUnit4/bin/GdUnitCmdTool.gd -a <testRoot>`) or one project-relative custom `.gd` entrypoint. It reports the raw exit code and captured output without parsing it into a false pass/fail guarantee.

`godomaster_launch_project` requires `GODOMASTER_ENABLE_PROCESS_LAUNCH=1`, a configured project root, `GODOMASTER_GODOT_PATH`, and an existing `project.godot`. The executable must be an absolute regular file outside the project root; Windows `.bat`, `.cmd`, and `.ps1` wrappers are rejected. Fixed argv is `["--path", projectRoot, "--editor"]` for editor mode and `["--path", projectRoot]` for game mode, with `shell: false`, `detached: true`, `stdio: "log-file"`, and a minimal allowlisted environment. `dryRun` validates and returns argv without spawning. A non-dry launch reports startup confirmation only (`runtimeVerified: false`), returns a `jobId`/`logPath`, and may execute project code or write Godot-managed files. `godomaster_get_process_status`, `godomaster_read_process_log`, and `godomaster_stop_process` accept only job IDs created by the current server process; stop uses SIGTERM and a bounded wait.

`godomaster_install_editor_bridge` copies the bundled `addons/godomaster_editor` addon into the project and adds `res://addons/godomaster_editor/plugin.cfg` to `[editor_plugins]` in `project.godot`. The addon opens a loopback TCP JSON bridge from the Godot editor. The MCP client sends only fixed operations with a per-request token; `godomaster_editor_edit_node` uses Godot's undo/redo history. The bridge does not expose arbitrary GDScript execution, arbitrary method names, remote network access, or filesystem access beyond the edited scene. `godomaster_editor_status` reports a disconnected state rather than inventing an editor session when the bridge is absent.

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

The default configuration is intentionally read-only. Writes, engine execution, editor bridge, and process launch are separate, explicit opt-ins:

- With no switches set, no filesystem write APIs are used and no Godot editor or project is launched. The only permitted process is the explicitly configured, bounded `--version` detection probe.
- `GODOMASTER_ENABLE_WRITES=1` enables only the write/edit tools described above. Writes stay inside `GODOMASTER_PROJECT_ROOT`/`CLAUDE_PROJECT_DIR`; delete is file-level with `expectedSha256`, there is no arbitrary binary write, and no write outside the configured sandbox.
- `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` enables only `godomaster_validate_project` and `godomaster_run_tests`. They use `GODOMASTER_GODOT_PATH`, fixed argv templates, bounded output, and fixed timeouts. They execute trusted project code and may write `.godot/`.
- `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` enables only the editor bridge tools. The addon binds to loopback; the MCP client accepts only fixed operations and enforces an optional shared token. The bridge operates on the currently edited scene and does not expose arbitrary GDScript or method execution.
- `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` enables only `godomaster_launch_project`. The executable must come from `GODOMASTER_GODOT_PATH`, be absolute, exist, be a regular file outside the project root, and not be a Windows script wrapper. Argv is fixed by mode; no caller-supplied arguments, environment overrides, shell, or PATH lookup are accepted.
- Launch, engine execution, and editor automation are not OS sandboxes. Godot may execute `@tool` scripts, editor/import plugins, or game code and may write `.godot/` or user data. Treat the configured project and Godot binary as trusted local code.
- `GODOMASTER_GODOT_PATH` is optional for detection and required for engine execution or launch; it must resolve outside the project root and does not bypass protected-path rules.
- No network requests are made by the server; the editor bridge uses a loopback-only local TCP connection.
- Filesystem tools are fail-closed: configure `GODOMASTER_PROJECT_ROOT` or `CLAUDE_PROJECT_DIR`, or explicitly set `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1`. Overriding a configured boundary requires `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`. Write, engine-execution, editor-bridge, and launch switches always require a configured root, regardless of the unconfigured-root opt-in.
- Windows UNC and device namespace project roots are rejected.
- Paths that escape the root are rejected.
- `.git`, `.godot`, `node_modules`, `.env*`, and the additional write-blocked segments are blocked case-insensitively on every platform, including when selected as a project root.
- Symbolic links and binary files are skipped during project scans; write and edit paths reject symbolic-link components.
- Scan limits cap project inspection at 2,000 files and 1 MiB per file. Search returns at most 20 results per call, reference reads are capped at 30,000 characters, and static findings are paginated at up to 500 items with an approximate 24,000-character serialized budget per page. Write limits are 512 KiB per file and 20 files/2 MiB per batch. Engine execution output is capped at 256 KiB, with a maximum 300-second timeout.

The server can still read any text file allowed by those rules inside the project root, and with writes enabled it can replace, patch, rename, or delete allowlisted text files in that root. Point `GODOMASTER_PROJECT_ROOT` only at projects you intend to expose, and enable writes, engine execution, the editor bridge, or launch only for trusted projects.

## Validation and evidence

A successful MCP response is not Godot validation. Use the acceptance plan to decide which checks are required, then run the appropriate parser, unit, scene, runtime, visual, export, or performance checks separately. Lifecycle-stage reviews such as design, market, legal, community, analytics, and release-readiness also require the named human evidence and approvals. Pass the resulting evidence to `godomaster_evaluate_acceptance` for a deterministic report; the evaluation itself does not run or verify the evidence. A write, scaffold, validation exit 0, test exit 0, or process start is not acceptance evidence; launch confirmation only proves the process started.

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
- **Write, validation, test, or launch rejected:** check that `GODOMASTER_ENABLE_WRITES=1`, `GODOMASTER_ENABLE_ENGINE_EXECUTION=1`, or `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` is set exactly, that `GODOMASTER_PROJECT_ROOT` is configured, and that `GODOMASTER_GODOT_PATH` points to an absolute executable outside the project root where required.
- **Write conflict:** read the file with `godomaster_read_project_file` and pass its `sourceContentHash` as `expectedSha256`; do not retry an overwrite, patch, rename, or delete without the current hash.
- **Process job not found:** process status/log/stop only recognize jobs created by the current server process; restarting the server starts a new job registry.
- **Editor bridge disconnected:** install the addon with `godomaster_install_editor_bridge`, restart the Godot editor, verify `GODOMASTER_ENABLE_EDITOR_BRIDGE=1`, and ensure the MCP and editor use the same loopback port and token.
- **Client cannot see the server:** confirm the client configuration was reloaded after adding the `mcpServers` entry.

## Scope and limitations

- Lifecycle references provide general workflow guidance. They do not provide live market data, sales forecasts, or professional legal, tax, or financial advice.
- The server does not execute marketing, community, support, backend, payment, or storefront operations.
- C# is not an equivalent content track; code templates and static audit are GDScript-oriented.
- Console porting and platform certification are outside the current export documentation.
- Static inspection, the resource graph, acceptance evaluation, and lifecycle routing are read-only prechecks. Write, validation, test, and launch results are sandboxed local operations, not Godot validation. None replace parser, import, runtime, test, export, playtest, legal, or platform review evidence.

## License

MIT. See [LICENSE](LICENSE).
