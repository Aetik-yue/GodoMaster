# GodoMaster MCP

GodoMaster MCP is the read-only stdio MVP for the GodoMaster knowledge base. It exposes canonical skill references, deterministic knowledge search, version gates, static project inspection, acceptance planning, and curated code templates to MCP clients.

The server does not run Godot, execute project code, run tests, perform imports, or write project files. It is a knowledge and static-analysis companion, not an editor automation bridge.

## Requirements

- Node.js 22 or newer.
- A built `mcp/dist/index.js`.
- An existing canonical skill directory at `.claude/skills/godomaster/`.
- An MCP client that supports stdio servers.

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

`npm run check` runs TypeScript checking and the test suite. `npm pack --dry-run` verifies the package file set without publishing it.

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
        "GODOMASTER_SKILL_ROOT": "C:/absolute/path/to/GodoMaster/.claude/skills/godomaster"
      }
    }
  }
}
```

Configuration rules:

- `command` must be `node` for this MVP.
- `args[0]` must be the absolute path to the built `mcp/dist/index.js` file.
- `GODOMASTER_SKILL_ROOT` should point to the canonical `.claude/skills/godomaster` directory, not a copied or generated mirror.
- `GODOMASTER_PROJECT_ROOT` optionally fixes the default project root and acts as a sandbox boundary. Explicit tool `projectRoot` values must stay inside it.
- `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1` explicitly permits tool inputs to select a project root outside `GODOMASTER_PROJECT_ROOT`; it is disabled by default.
- Use forward slashes in JSON paths, or escape Windows backslashes correctly.
- The repository intentionally does not include an active `.mcp.json`. Copying or merging the example is a deliberate per-user action.
- The Claude plugin marketplace installation does not automatically install, configure, or enable this MCP server.

If `GODOMASTER_SKILL_ROOT` is omitted, the server can resolve the canonical directory relative to its build output. Setting it explicitly is recommended for installed or relocated checkouts.

### Optional environment variables

| Variable | Purpose |
|----------|---------|
| `GODOMASTER_SKILL_ROOT` | Absolute path to the canonical GodoMaster skill directory. |
| `GODOMASTER_PROJECT_ROOT` | Default absolute Godot project root and sandbox boundary for static inspection. |
| `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE` | Set to `1` to allow explicit project roots outside the configured sandbox. Default: disabled. |
| `CLAUDE_PLUGIN_ROOT` | Fallback plugin root used to locate `.claude/skills/godomaster`. |
| `CLAUDE_PROJECT_DIR` | Fallback project root when `GODOMASTER_PROJECT_ROOT` is not set. |

A project root is not required for knowledge, catalog, version, or template requests. It is required when a tool needs to inspect a project and neither the tool input nor environment provides one.

## Transport and lifecycle

The MVP uses MCP over stdio only. The MCP client starts the process, sends JSON-RPC on stdin, and reads responses on stdout. Diagnostic output is written to stderr.

Do not run `node dist/index.js` as an interactive command expecting a prompt; it waits for an MCP client. Stop the server by closing the MCP client or sending its shutdown signal.

## Tools

All tools are annotated as read-only, non-destructive, idempotent, and closed-world.

| Tool | Purpose | Important inputs |
|-------|---------|------------------|
| `godomaster_catalog` | List references, routes, capabilities, templates, and index statistics without loading full documents. | `domain`, `includeSections` |
| `godomaster_search_knowledge` | Search canonical references with deterministic lexical matching and Chinese/English alias expansion. | `query`, `referenceIds`, `contentTypes`, `limit`, `offset` |
| `godomaster_get_reference` | Read a reference overview, checklist, section, or full document with source hashes and line numbers. | `referenceId`, `sectionId`, `part`, `includeRelated`, `maxChars` |
| `godomaster_get_version_info` | Return release metadata, documented Godot range, version gates, and reported validation evidence. | `engineVersion`, `capability` |
| `godomaster_inspect_project_static` | Perform read-only static checks on a Godot project. | `projectRoot`, `engineVersion` |
| `godomaster_plan_acceptance` | Build a version-aware acceptance plan from canonical checklists. All items remain pending. | `task`, `primaryReference`, `companionReferences`, `engineVersion`, `risk`, `validationDepth` |
| `godomaster_generate_code` | Return a curated canonical code template with source, constraints, dependencies, and acceptance items. No files are written. | `templateId` |

All tools return `schemaVersion: 1` with structured content and advertise a concrete output schema. Text content contains the same JSON payload for clients that do not consume structured output.

`godomaster_plan_acceptance` treats `validationDepth` as the minimum planned depth. It keeps every checklist item, marks `requiredForValidationDepth`, and assigns `plannedOrder` so clients can sequence work without silently dropping checks.

### Static inspection scope

`godomaster_inspect_project_static` can report on items such as:

- `project.godot` presence and Godot 4 configuration version.
- Main scene and autoload references.
- Recommended `.gitignore` entries and export preset presence.
- Literal `preload`/`load` resource paths.
- Scene `ext_resource` paths.
- Duplicate global `class_name` declarations.
- Known version-sensitive API usage.
- Fog shader and renderer compatibility.

These results are heuristic static findings. They do not prove that GDScript parses, a scene imports, a shader compiles, a test passes, a game runs, or an export succeeds. Output includes status counts, omitted-finding count, and coverage metadata when limits are reached.

## Resources

Resources provide read-only URI-addressable access to indexed canonical content.

| Resource | URI | Format |
|----------|-----|--------|
| Catalog | `godomaster://catalog` | JSON |
| Version information | `godomaster://version` | JSON |
| Version gates | `godomaster://version-gates` | JSON |
| Reference overview | `godomaster://reference/{id}` | Markdown |
| Acceptance checklist | `godomaster://checklists/{id}` | JSON |

Reference and checklist templates enumerate the canonical reference IDs supported by the loaded skill index.

## Prompts

The server registers workflow prompts that clients can insert into a conversation:

| Prompt | Purpose |
|--------|---------|
| `godomaster_intake` | Collect the minimum Godot project context before implementation. |
| `godomaster_implement_with_evidence` | Enforce Detect, Route, Implement, Validate, and Report with one primary and at most two companion references. |
| `godomaster_review_change` | Review a supplied diff against version gates, canonical references, and acceptance criteria. |
| `godomaster_acceptance_report` | Produce an evidence-based report separating passed, failed, not run, and blocked items. |

Prompts return guidance text; they do not execute commands or modify files.

## Security boundary

The MVP is intentionally read-only:

- No filesystem write APIs are used.
- No Godot executable is launched.
- No project scripts, scenes, shaders, tests, or exports are executed.
- No network requests are made by the server.
- Static project reads are constrained to the configured project root by default; overriding that boundary requires `GODOMASTER_ALLOW_PROJECT_ROOT_OVERRIDE=1`.
- Paths that escape the root are rejected.
- `.git`, `.godot`, `node_modules`, and `.env*` paths are blocked.
- Symbolic links and binary files are skipped during project scans.
- Scan limits cap project inspection at 2,000 files and 1 MiB per file. Search returns at most 20 results per call, reference reads are capped at 30,000 characters, and static findings are capped at 500 items with an approximate 24,000-character serialized budget.

The server can still read any text file allowed by those rules inside the project root. Point `GODOMASTER_PROJECT_ROOT` only at projects you intend to expose to the MCP client.

## Validation and evidence

A successful MCP response is not Godot validation. Use the acceptance plan to decide which checks are required, then run the appropriate parser, unit, scene, runtime, visual, export, or performance checks separately.

When reporting results, distinguish:

- passed checks with evidence;
- failed checks with logs;
- checks not run;
- checks blocked by missing tools or access.

## Troubleshooting

- **Server does not start:** verify Node.js 22+, run `npm run build`, and confirm the absolute `dist/index.js` path exists.
- **Skill root error:** verify `GODOMASTER_SKILL_ROOT` points to the directory containing `SKILL.md` and `references/`.
- **Project root error:** pass an absolute `projectRoot` or set `GODOMASTER_PROJECT_ROOT` to an existing directory.
- **Static findings seem incomplete:** check the reported scan statistics and limitations; dynamic paths, blocked directories, large files, and truncation can reduce coverage.
- **Client cannot see the server:** confirm the client configuration was reloaded after adding the `mcpServers` entry.

## License

MIT. See [LICENSE](LICENSE).
