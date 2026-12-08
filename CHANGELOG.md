# Changelog

All notable changes to GodoMaster are documented in this file.

## [Unreleased]

## [2.8.0] - 2026-12-08

### Added

- Added a bundled `godomaster_editor` Godot editor addon that exposes a loopback JSON bridge for live editor operations.
- Added `godomaster_editor_status`, `godomaster_editor_scene_tree`, and `godomaster_editor_inspect_node` for editor state, scene-tree, and Inspector-style property inspection.
- Added `godomaster_editor_edit_node` for undo/redo-aware node create, property set, delete, rename, reparent, and duplicate operations.
- Added `godomaster_editor_ui` for opening scenes, selecting nodes in the editor, saving the current scene, and requesting play/stop.
- Added `godomaster_install_editor_bridge` to install and enable the bundled addon from the MCP package.
- Added `GODOMASTER_ENABLE_EDITOR_BRIDGE` as an explicit opt-in gate, with loopback host/port and optional token configuration.
- Added editor bridge client, fake bridge protocol tests, addon installation tests, and cross-platform packed-smoke coverage.

### Changed

- The editor bridge addon is shipped under `mcp/editor-addon/godomaster_editor` and included in the packaged MCP artifact.
- Editor bridge tools remain disabled unless the explicit gate is enabled and the project root is configured.
- Documentation now covers editor bridge installation, token/port configuration, and the distinction between live editor state and saved project files.

### Security

- The bridge binds to loopback by default and rejects non-loopback host configuration.
- Only fixed bridge operations are exposed; arbitrary GDScript execution, arbitrary method calls, and unrestricted editor commands are not available.
- Editor mutations use Godot's undo/redo history and only operate on the currently edited scene.

## [2.7.0] - 2026-12-08

### Added

- Added `godomaster_validate_project` for fixed-argument Godot headless import validation and single-script parse checks with bounded output and structured exit results.
- Added `godomaster_run_tests` for GdUnit4 or a project custom test entrypoint, with fixed argv, timeout, captured stdout/stderr, and no command-shell interpretation.
- Added `godomaster_inspect_resource_graph` for static scene/resource/script dependency graphs, missing-path reporting, roots, and cycle detection.
- Added `godomaster_get_process_status`, `godomaster_read_process_log`, and `godomaster_stop_process` for MCP-started Godot jobs, including PID, lifecycle state, exit code, captured logs, and SIGTERM-based stopping.
- Added `godomaster_edit_project_files` with transactional write, exact-text patch, rename, and delete operations protected by `expectedSha256` and sandbox rollback.
- Added `GODOMASTER_ENABLE_ENGINE_EXECUTION` as an explicit opt-in gate for headless validation and test execution, requiring a configured project root.
- Added launch job IDs, log capture, and status tracking to `godomaster_launch_project`.

### Changed

- Launch output now reports `stdio: "log-file"` and exposes `jobId`, `logPath`, and `logCaptured`.
- Extended MCP schemas, annotations, security-boundary tests, engine-tool tests, resource-graph tests, process-manager tests, edit-files tests, packed smoke coverage, and documentation for the 2.7 tool surface.

### Security

- Headless validation, test execution, and project launch execute trusted local Godot and project code; all are separately opt-in and remain outside the default read-only mode.
- Edit operations only accept project-relative paths, allowlisted text/code extensions, and SHA-256-matched destructive operations; rename and delete are file-level only.
- Process logs are server-managed files, and process control accepts only job IDs created by the current MCP server instance.

## [2.6.0] - 2026-12-07

### Added

- Added `godomaster_read_project_file` for project-relative UTF-8 reads with line pagination, truncation metadata, and source/content SHA-256 hashes.
- Added `godomaster_create_project` for minimal Godot 4.3–4.6 project scaffolding with Forward+, Mobile, and GL Compatibility renderers, dry-run planning, and strict empty-directory rules.
- Added `godomaster_write_code` for atomic, transactional creates and hash-protected overwrites of allowlisted code and text files.
- Added `godomaster_launch_project` for fixed-argv Godot editor or game launch with startup confirmation, a minimal environment, and explicit `runtimeVerified: false`.
- Added `GODOMASTER_ENABLE_WRITES` and `GODOMASTER_ENABLE_PROCESS_LAUNCH` opt-in gates; both require a configured project root.
- Added write-sandbox path validation, extension allowlists, per-file/per-batch limits, symbolic-link rejection, batch rollback, and dry-run previews.

### Changed

- The MCP remains read-only by default; controlled writes and process launch are available only under explicit environment switches.
- Documentation now distinguishes project read, write, and launch modes and treats write/launch success as non-validation evidence.
- Extended MCP contract, security-boundary, output-contract, rollback, launch-provider, and packed-smoke coverage for the new tools.

### Security

- Write tools cannot escape the configured project sandbox and provide no delete, binary, arbitrary-extension, or arbitrary-path capability.
- Launch accepts only `GODOMASTER_GODOT_PATH`, rejects project-internal or script-wrapper executables, never searches PATH, and never uses a shell or caller-supplied argv.

## [2.5.0] - 2026-12-04

### Added

- Added `lifecycle.json` with eight canonical indie-game stages and reference mappings.
- Added 11 lifecycle references covering concept, game design, prototyping, production management, art/audio/narrative production, UX/accessibility, content pipelines, QA/release readiness, launch/marketing/community, live operations, and legal/compliance.
- Added lifecycle-stage filtering to catalog and task routing.
- Added the `godomaster://lifecycle` resource.
- Added lifecycle-aware acceptance methods, stage-aware default review depths, and `not_applicable` evidence with rationale.
- Added 11 reviewed Markdown document templates with canonical source provenance.
- Expanded Chinese/English search aliases for lifecycle, business, accessibility, analytics, and compliance terms.

### Changed

- Expanded the canonical library from 22 to 33 references across eight lifecycle stages.
- Extended acceptance planning and evaluation to preserve lifecycle stage and support non-engineering work.
- Made the validator derive reference counts from the canonical library and validate lifecycle assignment.
- Updated the installer to copy and require `lifecycle.json`.
- Repositioned README coverage around lifecycle stages and explicit professional-review boundaries.

### Fixed

- Aligned `.import` version-control guidance between project setup and asset-pipeline references.
- Made navigation-avoidance verification conditional on Godot 4.4+ or a documented 4.3 fallback.

## [2.4.0] - 2026-12-04

### Added

- Added `godomaster_route_task` for deterministic canonical task routing and ready-to-use acceptance-plan input.
- Added `godomaster_evaluate_acceptance` for machine-readable evaluation of user-supplied validation evidence.
- Added optional static preflight to acceptance plans, including summary, coverage, limitations, and result fingerprint.
- Added static-audit pagination, filters, full/page summaries, continuation offsets, and result fingerprints.
- Added fail-closed behavior for missing or corrupt required template and alias assets.
- Added `GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT` for explicit unrestricted per-call project roots.

### Changed

- Static-audit result-budget metadata is now separate from audit findings and no longer inflates warning summaries.
- Static findings use deterministic cross-platform ordering and remain retrievable beyond the default page budget.
- Explicit project roots are rejected when no sandbox root is configured unless the new opt-in is enabled.
- Windows UNC and device namespace project roots are rejected before filesystem resolution.

### Fixed

- Preserved the previous coherent index snapshot when a refresh fails on corrupt canonical data.
- Corrected static-audit omitted counts for offsets beyond the available result set.
- Clarified MCP rollback targets: 2.2.0 is the first MCP release; earlier rollbacks disable or remove MCP.

## [2.3.0] - 2026-12-04

### Added

- Added `godomaster_refresh_index` for atomic, read-only refreshes of the in-memory canonical index.
- Added catalog freshness metadata with `builtAt`, source fingerprint/file count, and `stale` status.
- Added stable structured MCP error codes and retryability metadata.
- Added static-audit `omittedByStatus` counts and severity-first result retention.
- Expanded static resource checks to `.tres`, `ResourceLoader.load(...)`, and `@export_file(...)`.
- Added end-to-end stdio sandbox, consumer contract, index snapshot, and expanded packed smoke tests.

### Changed

- Unified Godot version parsing and comparison across detection, version gates, static audit, and template validation.
- Made references, templates, and search aliases share one coherent index snapshot.
- Limited fog-shader renderer pass/fail findings to shaders reachable from the main scene or autoloads.
- Made packed CI derive the tarball filename from `npm pack --json` and validate the declared package bin target.
- Blocked protected project-root and path segments case-insensitively on every platform.

### Fixed

- Accepted legitimate no-patch stable Godot version output such as `4.4.stable.official.<hash>`.
- Rejected unknown Godot version suffixes consistently instead of accepting them as stable builds.
- Prevented prerelease engines from satisfying stable minimum-version requirements in static audit.
- Preserved full static-audit summaries when output truncation omits findings.
- Distinguished inaccessible paths from definitely missing files and avoided duplicate `project.godot` root findings.

## [2.2.0] - 2026-12-04

### Added

- Added read-only project context detection to the MCP contract, with an optional `GODOMASTER_GODOT_PATH` executable override.
- Added full-reference and section-reference MCP resource templates alongside the existing overview and checklist resources.
- Added packed-package installation and stdio smoke checks to the release governance checklist.
- Added a read-only stdio MCP MVP with canonical knowledge search, reference resources, version evidence, static project inspection, acceptance planning, and six curated code templates.
- Added MCP stdio integration, path-safety, read-only invariance, and cross-platform CI coverage.

### Changed

- Documented the MCP success-response contract: every successful tool result carries `schemaVersion: 1`, validated structured content, and an equivalent JSON text payload.
- Made static-audit `coverage` the recommended compatibility view; the duplicate `stats` fields remain available but are deprecated.
- Documented canonical-index lifecycle: restart the MCP process or refresh the index fingerprint after editing canonical skill content.
- Clarified that generated code templates are GDScript-oriented and require target-project validation.
- Added concrete MCP output schemas and `schemaVersion: 1` to every tool response.
- Added project-root sandboxing with an explicit opt-in override and Windows case-insensitive protected-path checks.
- Added static-audit summaries, coverage, omitted-finding counts, and stricter result limits.
- Made acceptance `validationDepth` affect required-depth markers and ordering without dropping checklist items.
- Extended the save template to concatenate canonical JSON helpers with the save manager.

### Fixed

- Hardened project-root containment across Windows and POSIX paths and retained explicit opt-in for out-of-sandbox roots.
- Preserved the read-only MCP boundary for context detection: no project execution, imports, tests, exports, or project-file writes.
- Unified canonical `StateMachine`, `ObjectPool`, `Hurtbox`, `HealthComponent`, and `ItemData` contracts across references.
- Corrected object-pool state tracking, TileMapPattern APIs, navigation rebaking, lobby registration, health-bar animation, dialog queue reentry, and audio request races.
- Corrected Godot version annotations for `@warning_ignore`, `static var`, and GdUnit4 compatibility guidance.

## [2.1.0] - 2026-12-02

### Removed

- Removed the npm distribution chain, including `package.json`, the publishing wrapper, and the asset synchronization script.
- Removed documentation that installed or synchronized a duplicated skill payload. `.claude/skills/godomaster/` is now the only skill source.

### Changed

- Reworked the entry workflow around context detection, reference routing, implementation, validation, and evidence-based reporting.
- Added workflow and version-gating guidance in `00-workflow-and-versioning.md` and connected it to the main routing table.
- Established a consistent version matrix: `skill.json` is the source of truth at `2.1.0`; plugin and marketplace manifests match it; `SKILL.md` no longer carries a version.
- Updated installation documentation to use the Claude plugin marketplace, pinned Shell installs, or manual copying from the canonical skill directory.
- Documented installer options `--check`, `--force`, and `--ref`, including fixed tag and full commit SHA examples.
- Expanded architecture and reference listings to cover all 22 documents, `00` through `21`, including localization, AI behavior, and the asset pipeline.
- Added route, version, and channel consistency checks for release validation and CI.
- Added the MIT license with `yanha` as the copyright author.

### Fixed

- Corrected code examples and references, including movement examples that now use the declared `SPEED` constant.
- Corrected the documented source of truth and removed stale directory-tree entries for the former distribution chain.

### Validation

- `scripts/validate-skill.mjs` passes for 22 routed references and consistent `2.1.0` metadata.
- `tests/install.test.sh` passes all 28 offline installer regression checks.
- Corrected physics, UI, save, and networking GDScript examples parse with Godot `4.7.2.stable`.
- Godot `4.3`–`4.6` engine behavior and renderer-specific shader compilation were not independently exercised in this release; verify them against the target project's pinned engine.
