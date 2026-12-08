# GodoMaster

<p align="center">
  <img src="icon.png" width="128" height="128" alt="GodoMaster"><br>
  <img src="https://img.shields.io/github/stars/aetik-yue/GodoMaster?style=flat-square&label=stars" alt="Stars">
  <img src="https://github.com/Aetik-yue/GodoMaster/actions/workflows/ci.yml/badge.svg" alt="CI">
</p>

[**简体中文**](README.md) | **English**

A Claude Code skill for the full indie-game lifecycle: concept, design, prototyping, production management, Godot 4.3–4.6 implementation, QA, release, launch, live operations, and compliance. It currently includes **33 references**; [lifecycle.json](.claude/skills/godomaster/lifecycle.json) is the canonical stage mapping, while the SKILL and README stage tables are human-readable summaries that must be kept in sync.

> Engine behavior is version-specific. Business, marketing, legal, and financial references provide workflow guidance, not live market data or professional advice.

## Lifecycle Coverage

| Stage | Main question | References | Deliverables / exit evidence |
|-------|---------------|------------|------------------------------|
| **Foundation** | Is the context, version, and validation boundary clear? | 00–02 | Reproducible context and agreed acceptance boundary |
| **Concept** | Is this game worth making and feasible? | 22 | Concept brief, scope contract, go/revise/pivot/stop |
| **Design** | Is the core loop understood and validated? | 23–24 | GDD, prototype report, vertical-slice exit criteria |
| **Production** | Can the team finish the agreed scope? | 25–28 | Milestone plan, asset/UX/content pipelines, reviews |
| **Implementation** | Is the Godot change correct and supported? | 03–11, 13–16, 18–21 | Smallest coherent change plus parser/test/runtime/visual evidence |
| **Release** | Is the candidate safe to ship and launch? | 12, 17, 29–30 | QA evidence, RC, go/no-go, storefront and launch runbook |
| **Live** | Can the game be operated and improved safely? | 31 | Telemetry, event cadence, incident response, patches, postmortem |
| **Governance** | Are rights, privacy, and platform obligations tracked? | 32 | Rights/compliance register and escalations |

## Technical Domains

| Domain | Coverage |
|--------|----------|
| **Project Setup** | Renderer selection, folder structure, .gitignore, autoloads, input map |
| **Editor** | Shortcuts, panels, debugger, profiler, remote scene tree |
| **GDScript** | Type system, @export, signals, movement patterns, state machine, object pooling |
| **Nodes & Scenes** | Common node reference, scene composition, lifecycle, component pattern |
| **2D / 3D** | Sprites, TileMapLayer, parallax, lighting, models, PBR, environment, navigation |
| **Physics & Animation** | Collision layers, hitbox/hurtbox, raycasting, rigid bodies, Tween, AnimationTree |
| **UI / Input / Audio** | Controls, themes, dialogue, remapping, gamepad, touch, buses, spatial audio |
| **Export & Performance** | Windows/macOS/Linux/Web/Android/iOS, CI/CD, performance budgets |
| **Data & Networking** | Save migration, JSON, Resources, ENet, RPC, lobby, client prediction |
| **Architecture & Assets** | Custom Resources, @tool, GDExtension, import plugins, addons |
| **Testing & Localization** | GdUnit4, scene/integration tests, .po/.csv, plurals, RTL, pseudolocalization |
| **AI Behavior** | State machines, behavior trees, utility AI, NavigationAgent, LimboAI |

## Installation

The only skill source in the repository is `.claude/skills/godomaster/`. The plugin marketplace, Shell installer, and manual installation all consume that single source; no second distribution copy is maintained.

### Claude Plugin Marketplace (Recommended)

Run these commands in Claude Code:

```text
/plugin marketplace add Aetik-yue/GodoMaster
/plugin install godomaster@godomaster-skill
```

The first command registers this repository as a marketplace. The second installs the `godomaster` plugin.

### Shell Install (Pinned Tag or Commit)

Pin the current release tag:

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0
```

Pin a full commit SHA:

```bash
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref <full-commit-sha>
```

Installer options:

- `--check`: inspect the current installation and print its version and path without changing files.
- `--force`: replace an existing installation.
- `--ref <tag-or-commit>`: fetch the skill source from a specific tag or full commit SHA for reproducible installation.

When running directly from a local repository, the skill files must be committed. Commit or stash local changes first, or use `--ref` to install a committed revision.

Examples:

```bash
# Check the installation status for the pinned tag
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0 --check

# Force reinstall the pinned tag
curl -fsSL https://raw.githubusercontent.com/Aetik-yue/GodoMaster/v2.8.0/install.sh \
  | bash -s -- --ref v2.8.0 --force
```

### Manual Copy

From the repository root:

```bash
mkdir -p "$HOME/.claude/skills"
cp -R .claude/skills/godomaster "$HOME/.claude/skills/"
```

The target should contain 33 references (`00`–`32`) and the lifecycle manifest:

```text
~/.claude/skills/
└── godomaster/
    ├── SKILL.md              # Main entry (stages + routing)
    ├── lifecycle.json        # Eight stages and reference mapping
    └── references/           # 33 detailed reference documents
        ├── 00-workflow-and-versioning.md
        ├── 01-godot-project-setup.md
        ├── ...
        ├── 21-godot-asset-pipeline.md
        ├── 22-game-concept-preproduction.md
        ├── 23-game-design-balance.md
        ├── 24-prototyping-vertical-slices.md
        ├── 25-production-management-scope.md
        ├── 26-art-audio-narrative-production.md
        ├── 27-ux-accessibility.md
        ├── 28-content-pipelines-data-validation.md
        ├── 29-qa-release-readiness.md
        ├── 30-launch-storefront-marketing-community.md
        ├── 31-live-ops-analytics-monetization.md
        └── 32-legal-rights-compliance.md
```

## Usage

Type `/godomaster` to invoke the main skill, or describe the lifecycle decision you need:

- "validate whether this game concept is worth making" → concept and pre-production
- "cut the scope to a finishable MVP" → production management
- "design the core loop and difficulty curve" → game design and balance
- "plan a playable vertical slice" → prototyping
- "audit UI accessibility" → UX and accessibility
- "prepare a Steam page and launch plan" → launch, storefront, and marketing
- "design post-launch telemetry and events" → live operations
- "review third-party assets and privacy risk" → rights and compliance
- "set up a new Godot project" → project setup
- "write a player movement script" → GDScript + physics
- "create a dissolve shader" → shaders
- "implement save game" → file I/O
- "optimize draw calls" → performance

## Agent Integration (Optional)

If you use Godot-related Agents like `godot-master`, you can wire them to the skill's knowledge base. Edit the Agent config file (e.g. `~/.claude/agents/godot-master.md`) and add before the knowledge scope section:

```markdown
## Knowledge Base

When detailed technical reference is needed, read the following GodoMaster skill files:

- **Entry point**: `~/.claude/skills/godomaster/SKILL.md` (stage + routing index)
- **Reference directory**: `~/.claude/skills/godomaster/references/`, 33 modules total (00–32)
- **Lifecycle manifest**: `~/.claude/skills/godomaster/lifecycle.json`, eight stages with reference mapping

| File | Content |
|------|---------|
| `00-workflow-and-versioning.md` | Version gates, execution boundaries, acceptance workflow |
| `01-godot-project-setup.md` | Project config, renderer, folder structure, autoloads |
| `02-godot-editor-mastery.md` | Editor shortcuts, panels, debug tools |
| `03-gdscript-pro.md` | GDScript type system, signals, state machines, object pooling |
| `04-godot-nodes-scenes.md` | Node reference, scene composition, lifecycle, component pattern |
| `05-godot-2d-fundamentals.md` | Sprites, TileMap, parallax, 2D lighting, camera |
| `06-godot-3d-fundamentals.md` | Model import, PBR materials, lighting, environment, navigation |
| `07-godot-physics.md` | Collision layers, hitbox/hurtbox, raycasting, rigid bodies, joints |
| `08-godot-animation.md` | AnimationPlayer, Tween, AnimationTree |
| `09-godot-ui-design.md` | Control nodes, layouts, anchors, themes, dialog system |
| `10-godot-audio.md` | Audio buses, SFX pool, spatial audio, dynamic music |
| `11-godot-input-system.md` | Input Map, gamepad, touch, key rebinding |
| `12-godot-export-deploy.md` | Export presets, CI/CD, Steam/itch.io |
| `13-godot-performance.md` | Profiling, draw calls, MultiMesh, pooling |
| `14-godot-file-io.md` | Save/load system, JSON, ConfigFile, encryption |
| `15-godot-shaders.md` | CanvasItem shaders, Spatial shaders, post-processing |
| `16-godot-networking.md` | ENet, RPC, synchronizers, lobbies, client prediction |
| `17-godot-testing.md` | GdUnit4, unit/scene testing, mocking, CI/CD |
| `18-godot-architecture-tooling.md` | Custom Resources, @tool scripts, GDExtension, EditorPlugin, EditorScript |
| `19-godot-localization.md` | Localization, tr(), TranslationServer, plural rules, pseudolocalization |
| `20-godot-ai-behavior.md` | State machines, behavior trees, utility AI, navigation AI, LimboAI |
| `21-godot-asset-pipeline.md` | ResourceImporter, EditorImportPlugin, addon ecosystem |
| `22-game-concept-preproduction.md` | Audience, promise, feasibility, scope, risk, and concept gate |
| `23-game-design-balance.md` | Core loop, rules, progression, economy, difficulty, tuning |
| `24-prototyping-vertical-slices.md` | Prototype hypotheses, playtests, vertical slice, productionization |
| `25-production-management-scope.md` | Milestones, backlog, estimates, risk, and change control |
| `26-art-audio-narrative-production.md` | Art/audio/narrative direction, specs, outsourcing, handoff |
| `27-ux-accessibility.md` | Player journeys, onboarding, usability, and accessibility audit |
| `28-content-pipelines-data-validation.md` | Content schemas, stable IDs, linting, localization sync |
| `29-qa-release-readiness.md` | QA strategy, device matrix, RC, go/no-go, rollback |
| `30-launch-storefront-marketing-community.md` | Store page, wishlist, press/creators, community, launch runbook |
| `31-live-ops-analytics-monetization.md` | Telemetry, funnels, events, incidents, monetization operations |
| `32-legal-rights-compliance.md` | IP, licenses, privacy, ratings, platform policy, tax checkpoints |
```

Once configured, the Agent will consult these references when answering Godot questions, sharing the same knowledge base as the Skill.

## MCP Integration (Optional, Read-only by Default; Writes, Engine Execution, Editor Bridge, and Launch Require Explicit Opt-in)

The repository includes an independent `mcp/` subpackage that exposes the GodoMaster knowledge base to MCP clients over stdio. In its default configuration the server is read-only: it does not write project files, run tests, import resources, or launch the Godot editor or a game. When a Godot path is explicitly configured, detect may perform a bounded version probe with the fixed `--version` argument; it never loads the project.

Controlled writes, engine execution, and launch require both an explicit switch and a configured project sandbox:

- `GODOMASTER_ENABLE_WRITES=1` enables `godomaster_create_project`, `godomaster_write_code`, and `godomaster_edit_project_files`. Writes are restricted to allowlisted text/code extensions inside the project root, with path protection, per-file and per-batch limits, hash-protected overwrites, batch rollback, and `dryRun` support.
- `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` enables `godomaster_validate_project` and `godomaster_run_tests`. It uses only the absolute `GODOMASTER_GODOT_PATH` executable; validation is fixed-argument headless import or single-script parse checking, and tests use GdUnit4 or a project custom entrypoint. Project code may execute and `.godot/` may be written.
- `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` enables the Godot editor bridge. Install `addons/godomaster_editor` with `godomaster_install_editor_bridge`, restart the editor, then inspect or modify the current scene tree, nodes, and Inspector properties, or open/save/select/play scenes. The bridge listens on loopback by default and supports a port and optional token.
- `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` enables `godomaster_launch_project` using the absolute executable in `GODOMASTER_GODOT_PATH`, with fixed argv `--path <project> [--editor]`. Started jobs can be managed through `godomaster_get_process_status`, `godomaster_read_process_log`, and `godomaster_stop_process`.
- All switches require `GODOMASTER_PROJECT_ROOT` or `CLAUDE_PROJECT_DIR`; without one, startup fails rather than allowing unbounded writes, execution, editor operations, or launch.

Plugin marketplace installation does not automatically install, configure, or enable this MCP server; client configuration is a deliberate user action.

### Choose an Access Mode

| Mode | Required configuration | Available capabilities |
|------|------------------------|------------------------|
| **Knowledge-only** | Set only `GODOMASTER_SKILL_ROOT` | Catalog, task routing, knowledge search, reference reads, version gates, templates, and acceptance planning |
| **Project-aware read-only** | Also set `GODOMASTER_PROJECT_ROOT` | Knowledge capabilities plus project file reads, context detection, static preflight, resource dependency graph, and process status; nothing is written and Godot is never launched |
| **Project write mode** | Also set `GODOMASTER_ENABLE_WRITES=1` | Controlled writes, patch/rename/delete edits, and minimal Godot project scaffolding, all confined to the project sandbox |
| **Engine execution mode** | Also set `GODOMASTER_ENABLE_ENGINE_EXECUTION=1` and `GODOMASTER_GODOT_PATH` | Headless import validation and GdUnit4/custom test execution |
| **Editor bridge mode** | Also set `GODOMASTER_ENABLE_EDITOR_BRIDGE=1` | Live edited scene tree, node, Inspector property, and basic editor UI operations |
| **Project launch mode** | Also set `GODOMASTER_ENABLE_PROCESS_LAUNCH=1` and `GODOMASTER_GODOT_PATH` | Editor/game launch with PID, log, and stop management; fixed argv only, no arbitrary command execution |

Configure a project root only when you need to inspect or modify a specific Godot project. Knowledge search and routing work without one.

### Build and Configure

Node.js 22 or newer is required. From the repository root:

```bash
cd mcp
npm ci
npm run build
```

Use [.mcp.json.example](.mcp.json.example) as a template, merge `mcpServers.godomaster` into your client's MCP configuration, and replace the example paths with absolute paths on your machine:

- `command` uses `node`;
- `args[0]` points to the absolute path `.../GodoMaster/mcp/dist/index.js`;
- `env.GODOMASTER_SKILL_ROOT` points to the canonical skill directory `.../GodoMaster/.claude/skills/godomaster`, including `SKILL.md`, `lifecycle.json`, and `references/`.
- Optional `env.GODOMASTER_GODOT_PATH` explicitly selects the absolute path of a Godot executable; the example uses a placeholder path, so delete the key when it is not needed. It must resolve to a regular file outside the project root, and the probe uses only the fixed `--version` argument without loading the project.
- Optional `env.GODOMASTER_PROJECT_ROOT` fixes the default project root and acts as the sandbox boundary for all reads, writes, engine execution, editor bridge, and launches; explicit `projectRoot` values cannot escape it by default.
- Without a configured project root, explicit `projectRoot` values are rejected unless `env.GODOMASTER_ALLOW_UNCONFIGURED_PROJECT_ROOT=1` is intentionally set. Write, engine-execution, editor-bridge, and launch switches cannot bypass the project-root requirement.
- Escaping that boundary requires explicitly setting `env.GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`; it is disabled by default.
- Writes are off by default; set `env.GODOMASTER_ENABLE_WRITES=1` only when needed. Engine execution is off by default; set `env.GODOMASTER_ENABLE_ENGINE_EXECUTION=1` only when needed. The editor bridge is off by default; set `env.GODOMASTER_ENABLE_EDITOR_BRIDGE=1` only when needed. Launch is off by default; set `env.GODOMASTER_ENABLE_PROCESS_LAUNCH=1` only when needed. Configuring a project root or Godot path does not enable any capability automatically.
- The editor bridge listens on `env.GODOMASTER_EDITOR_BRIDGE_HOST=127.0.0.1` and `env.GODOMASTER_EDITOR_BRIDGE_PORT=9876` by default; the host must be loopback. Optional `env.GODOMASTER_EDITOR_BRIDGE_TOKEN` must match the value in the Godot editor process environment.

The repository does not include an active `.mcp.json` and does not enable MCP automatically. See [mcp/README.md](mcp/README.md) for full configuration, security boundaries, and troubleshooting.

### Typical Workflow

1. `godomaster_route_task`: provide a task and optional `lifecycleStage` to get the relevant references, routes, and acceptance recommendations.
2. `godomaster_get_reference`: read only the `overview` or `checklist` you need instead of pulling the full document.
3. `godomaster_generate_code`: request a code or document starter with canonical provenance and constraints.
4. `godomaster_inspect_project_static` and `godomaster_inspect_resource_graph`: run static preflight and scene/resource dependency inspection; skip when no project root is configured.
5. `godomaster_read_project_file`: read the project text you intend to change and capture its `sourceContentHash`.
6. `godomaster_write_code` or `godomaster_edit_project_files`: with writes enabled, overwrite/patch/rename/delete files with matching `expectedSha256`, or preview with `dryRun`; `godomaster_create_project` scaffolds a minimal Godot 4.3–4.6 project into an empty directory.
7. `godomaster_install_editor_bridge`: install and enable the editor bridge addon; after restarting the Godot editor with `GODOMASTER_ENABLE_EDITOR_BRIDGE=1`, use `godomaster_editor_status`, `godomaster_editor_scene_tree`, `godomaster_editor_inspect_node`, `godomaster_editor_edit_node`, and `godomaster_editor_ui` on the live scene.
8. `godomaster_validate_project`: with engine execution enabled, run fixed-argument headless import or single-script parse checks and capture the exit code and output.
9. `godomaster_run_tests`: run GdUnit4 or a custom entrypoint; the exit code and raw stdout/stderr are evidence, not an automatic pass claim.
10. `godomaster_plan_acceptance`: build the stage-aware acceptance checklist. Parser, test, runtime, export, and visual checks still run in Godot or CI.
11. `godomaster_evaluate_acceptance`: submit real evidence and receive a passed, failed, not-run, and blocked report.

A successful write only means the files landed as requested; it does not prove Godot parsed or ran them. `godomaster_validate_project` exit 0 only means the fixed headless check did not fail, not that runtime, scenes, tests, or export succeeded. `godomaster_launch_project` confirms process startup and returns a job ID; Godot may execute project `@tool` scripts, plugins, and game code, and may write `.godot/` or user data on its own. `godomaster_get_process_status`, `godomaster_read_process_log`, and `godomaster_stop_process` only manage jobs created by the current MCP server instance. Editor bridge tools operate on the current open editor scene and do not save automatically; call `godomaster_editor_ui` with `save_scene` to persist.

### MCP Tools

| Tool | Purpose |
|------|---------|
| `godomaster_catalog` | List references, routes, capabilities, templates, and index statistics with lifecycle-stage filtering |
| `godomaster_route_task` | Rank canonical routes for a task and lifecycle stage, and suggest acceptance-plan input |
| `godomaster_search_knowledge` | Search canonical references with deterministic lexical matching |
| `godomaster_get_reference` | Read a reference overview, section, checklist, or full document |
| `godomaster_get_version_info` | Query release metadata, Godot version gates, and validation evidence |
| `godomaster_detect_godot` | Detect project configuration and version context read-only, without launching a Godot project |
| `godomaster_inspect_project_static` | Perform read-only static checks on a Godot project |
| `godomaster_inspect_resource_graph` | Build scene/resource/script dependency graphs, missing references, and cycles |
| `godomaster_read_project_file` | Read UTF-8 project text with line pagination, truncation, and SHA-256 |
| `godomaster_plan_acceptance` | Build an acceptance plan from canonical checklists with optional static preflight |
| `godomaster_evaluate_acceptance` | Evaluate user-supplied acceptance evidence without running commands or Godot |
| `godomaster_generate_code` | Return a code or Markdown document template with source and constraints without writing files |
| `godomaster_create_project` | Scaffold a minimal Godot project into an empty sandbox directory (requires the write switch) |
| `godomaster_write_code` | Create or overwrite allowlisted code/text files with hash protection, rollback, and dry-run (requires the write switch) |
| `godomaster_edit_project_files` | Transactional write/patch/rename/delete file operations with hash protection (requires the write switch) |
| `godomaster_install_editor_bridge` | Install and enable the bundled Godot editor bridge addon (requires the write switch) |
| `godomaster_editor_status` | Query editor bridge connection, version, current scene, selection, and playback state |
| `godomaster_editor_scene_tree` | Read the live edited scene tree hierarchy, node types, and paths |
| `godomaster_editor_inspect_node` | Read Inspector-visible node properties and serialized values |
| `godomaster_editor_edit_node` | Create, delete, rename, reparent, duplicate, or set properties through editor undo/redo |
| `godomaster_editor_ui` | Open a scene, select a node, save the scene, or request play/stop |
| `godomaster_validate_project` | Fixed-argument headless import or single-script parse check (requires the engine-execution switch) |
| `godomaster_run_tests` | Run GdUnit4 or a custom test entrypoint with fixed arguments (requires the engine-execution switch) |
| `godomaster_launch_project` | Launch the configured Godot editor/game with fixed argv and return a job ID (requires the launch switch) |
| `godomaster_get_process_status` | Query MCP-started Godot jobs, PID, status, and log size |
| `godomaster_read_process_log` | Read paginated stdout/stderr logs for an MCP-started job |
| `godomaster_stop_process` | Stop an MCP-started job by job ID |
| `godomaster_refresh_index` | Atomically refresh the in-memory canonical index without writing files |

The MCP exposes lifecycle, catalog, version, version-gates, reference, full-reference, section-reference, and checklist resources, plus intake, implement-with-evidence, review-change, and acceptance-report prompts. `godomaster_catalog` and `godomaster_route_task` support `lifecycleStage`; `godomaster_get_reference` supports `overview`, `checklist`, `section`, and `full`. Static inspection supports `offset`, `limit`, status/rule/file/confidence filters, `nextOffset`, and `resultFingerprint` for continuation and page consistency. Every successful tool response guarantees `schemaVersion: 1`, `structuredContent` matching its advertised output schema, and equivalent JSON text; failures return `isError: true` with a stable error code. Code and lifecycle-document templates carry canonical source provenance. Index, templates, and aliases share one snapshot; call `godomaster_refresh_index` to atomically refresh after canonical content changes. Acceptance plans use stage-aware defaults, evidence supports `not_applicable`, and evaluation only organizes user evidence without running tests. Detect, static inspection, and the resource graph are read-only prechecks, not substitutes for Godot parser, import, runtime, test, or export validation; write, validation, test, and launch results are likewise not acceptance evidence.

Write-tool boundary: only `.gd`, `.tscn`, `.tres`, `.gdshader`, `.shader`, `.cfg`, `.godot`, `.json`, `.md`, `.txt`, and `.gitignore` are allowed; absolute paths, `..`, symbolic links, `.git`, `.godot`, `node_modules`, `.env*`, secret-like files, and Windows reserved names are rejected; limits are 512 KiB per file and 20 files/2 MiB per batch; overwrite, patch, rename, and delete require a matching `expectedSha256`; any batch failure rolls back files already written. Engine execution accepts only an absolute executable path in `GODOMASTER_GODOT_PATH`, never searches PATH, rejects executables inside the project root, and uses fixed command templates; tests only add a validated project `testRoot` or `scriptPath`. Launch uses fixed argv and never builds a shell command; process status, log, and stop only accept job IDs created by the current MCP server instance.

## Scope and Limitations

- **No live market data, sales forecasts, or professional legal, tax, or financial advice.** Lifecycle references provide workflows, checklists, and escalation paths; qualified people must make final decisions.
- **No automatic marketing, community, support, backend, payment, or storefront operations.** The MCP is read-only by default and does not publish content or change live configuration; write, engine-execution, editor-bridge, and launch capabilities apply only to a configured project sandbox under explicit switches.
- **C# is not currently an equivalent support track.** Code templates and static audit are GDScript-oriented; C# projects still require their own compilation and tests.
- **Console porting, certification, and platform-holder workflows are outside the current documentation scope.** Covered export targets are the documented desktop, web, and mobile platforms.
- **The Godot range is documented guidance, not a verified guarantee.** Only explicitly recorded test runs count as engine verification; CI validates GodoMaster itself, not games or every engine/renderer/platform combination.

## Testing

Run from the repository root:

```bash
# Skill routing, SemVer, version matrix, lockfile, README tag, CHANGELOG, link, and logo validation
node scripts/validate-skill.mjs

# Shell installer regression tests
bash tests/install.test.sh

# MCP typecheck, build, and tests
cd mcp
npm ci
npm run check
npm pack --dry-run
```

`npm pack --dry-run` checks package contents; actual packed installation and stdio smoke tests must run in an isolated directory as described in [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md), not stop at a dry-run. See [MIGRATION.md](MIGRATION.md) for upgrade and rollback steps.

GitHub Actions runs skill validation, installer regressions, MCP tests, and real packed-install/stdio smoke checks on Ubuntu, macOS, and Windows; ShellCheck runs separately on Ubuntu.

## Structure

```text
GodoMaster/
├── skill.json                    # Skill metadata and version source
├── README.md                     # Chinese documentation (main page)
├── README.en.md                  # English documentation
├── README.en-US.md               # Compatibility entry for English documentation
├── CLAUDE.md                     # Project guidance
├── CHANGELOG.md                  # Release notes
├── MIGRATION.md                  # Upgrade and rollback guide
├── RELEASE_CHECKLIST.md          # Release quality gates
├── scripts/
│   └── validate-skill.mjs        # Structure and release governance validation
├── LICENSE                       # MIT license
├── install.sh                    # Shell installer
├── .mcp.json.example             # MCP stdio template (not enabled automatically)
├── .gitignore
├── .claude-plugin/
│   ├── plugin.json               # Plugin configuration
│   └── marketplace.json          # Marketplace listing configuration
├── mcp/                          # Independent MCP package (read-only by default; write/engine/editor/launch opt-in)
│   ├── package.json              # Version matches skill.json
│   ├── package-lock.json
│   ├── README.md
│   ├── LICENSE
│   ├── data/                     # Search aliases and curated template metadata
│   ├── editor-addon/             # Godot editor bridge addon
│   ├── src/                      # MCP server, index, tools, and safety layer
│   └── test/                     # Unit, integration, and stdio smoke tests
└── .claude/skills/godomaster/     # Single skill source
    ├── SKILL.md                  # Main skill (stages + routing)
    ├── lifecycle.json            # Eight lifecycle stages and reference mapping
    └── references/               # 33 detailed reference documents (00–32)
        ├── 00-workflow-and-versioning.md      # Workflow and version gates
        ├── 01-godot-project-setup.md          # Project setup
        ├── 02-godot-editor-mastery.md         # Editor mastery
        ├── 03-gdscript-pro.md                 # Advanced GDScript
        ├── 04-godot-nodes-scenes.md           # Nodes and scenes
        ├── 05-godot-2d-fundamentals.md        # 2D fundamentals
        ├── 06-godot-3d-fundamentals.md        # 3D fundamentals
        ├── 07-godot-physics.md                # Physics
        ├── 08-godot-animation.md              # Animation
        ├── 09-godot-ui-design.md              # UI design
        ├── 10-godot-audio.md                  # Audio
        ├── 11-godot-input-system.md           # Input
        ├── 12-godot-export-deploy.md          # Export and deployment
        ├── 13-godot-performance.md            # Performance
        ├── 14-godot-file-io.md                # File I/O
        ├── 15-godot-shaders.md                # Shaders
        ├── 16-godot-networking.md             # Networking
        ├── 17-godot-testing.md                # Testing and CI
        ├── 18-godot-architecture-tooling.md   # Architecture and editor tooling
        ├── 19-godot-localization.md           # Localization
        ├── 20-godot-ai-behavior.md            # AI behavior
        ├── 21-godot-asset-pipeline.md         # Asset pipeline
        ├── 22-game-concept-preproduction.md   # Concept and pre-production
        ├── 23-game-design-balance.md          # Game design and balance
        ├── 24-prototyping-vertical-slices.md  # Prototyping and vertical slices
        ├── 25-production-management-scope.md  # Production management
        ├── 26-art-audio-narrative-production.md
        ├── 27-ux-accessibility.md
        ├── 28-content-pipelines-data-validation.md
        ├── 29-qa-release-readiness.md
        ├── 30-launch-storefront-marketing-community.md
        ├── 31-live-ops-analytics-monetization.md
        └── 32-legal-rights-compliance.md
```

## Quick Reference

### Basic GDScript Structure

```gdscript
extends CharacterBody2D
class_name Player

const SPEED := 300.0
signal health_changed(new_health: int)

@export var max_health := 100
@onready var sprite := $Sprite2D

var health: int
var velocity := Vector2.ZERO

func _ready() -> void:
    health = max_health

func _physics_process(delta: float) -> void:
    var direction := Input.get_axis("move_left", "move_right")
    velocity.x = direction * SPEED
    move_and_slide()
```

### Common Node Compositions

```text
Player (CharacterBody2D)
├── CollisionShape2D
├── Sprite2D / AnimatedSprite2D
├── AnimationPlayer
├── Camera2D
├── Hitbox (Area2D) → CollisionShape2D
└── Hurtbox (Area2D) → CollisionShape2D

HUD (CanvasLayer)
├── MarginContainer
│   ├── HealthBar (TextureProgressBar)
│   └── ScoreLabel (Label)
```

### Renderer Selection

| Renderer | Use Case |
|----------|----------|
| **Forward+** | Desktop, high fidelity |
| **Mobile** | Mid-range devices, balanced quality & performance |
| **Compatibility** | Low-end devices, Web, legacy hardware |

### Collision Layer Planning

```text
Layer 1: Player      Mask: 2,3,4
Layer 2: Walls      Mask: (none)
Layer 3: Enemies    Mask: 1,2
Layer 4: Pickups   Mask: 1
```

## License

MIT. See [LICENSE](LICENSE).
