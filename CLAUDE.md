# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## Project Overview

GodoMaster is a Claude Code skill for the indie-game lifecycle and Godot 4.3–4.6 implementation. It covers concept, design, prototyping, production, Godot engineering, QA, release, launch, live operations, governance, and the technical domains needed to build and ship a Godot game.

## Architecture

```text
.claude/skills/godomaster/     # Single source of truth
├── SKILL.md                  # Main skill (stages + routing)
├── lifecycle.json            # Eight lifecycle stages and reference mapping
└── references/               # 33 detailed reference documents (00–32)
    ├── 00-workflow-and-versioning.md
    ├── 01-godot-project-setup.md
    ├── 02-godot-editor-mastery.md
    ├── 03-gdscript-pro.md
    ├── 04-godot-nodes-scenes.md
    ├── 05-godot-2d-fundamentals.md
    ├── 06-godot-3d-fundamentals.md
    ├── 07-godot-physics.md
    ├── 08-godot-animation.md
    ├── 09-godot-ui-design.md
    ├── 10-godot-audio.md
    ├── 11-godot-input-system.md
    ├── 12-godot-export-deploy.md
    ├── 13-godot-performance.md
    ├── 14-godot-file-io.md
    ├── 15-godot-shaders.md
    ├── 16-godot-networking.md
    ├── 17-godot-testing.md
    ├── 18-godot-architecture-tooling.md
    ├── 19-godot-localization.md
    ├── 20-godot-ai-behavior.md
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

mcp/                            # Independent stdio MCP subpackage (read-only by default; write/engine/editor/launch opt-in)
├── package.json                # Version must match skill.json
├── package-lock.json
├── src/
├── README.md
└── LICENSE
```

## Source, Routing, Version, and Channel Consistency

**Single source of truth:** `.claude/skills/godomaster/`

Edit reference files directly under `.claude/skills/godomaster/references/`. When a reference is added, removed, reassigned, or renamed, update `SKILL.md` routing, `lifecycle.json`, aliases, templates, tests, README counts, and the MCP contract in the same change. Do not create a generated distribution mirror.

**Version matrix:**

- `skill.json` is the version source of truth.
- `.claude-plugin/plugin.json` must match `skill.json`.
- `.claude-plugin/marketplace.json` must match `skill.json` in both `metadata.version` and the plugin entry's `version`.
- `mcp/package.json` must match `skill.json`; the independent MCP subpackage is versioned with the skill.
- `mcp/package-lock.json` must match `skill.json` at both the top-level `version` and `packages[""].version`.
- `SKILL.md` does not carry a version field.
- README installation examples must pin the same release tag.
- `CHANGELOG.md` must contain a dated heading for the canonical version.

**Channel consistency:**

- Plugin marketplace, Shell installer, and manual copy instructions must all resolve to `.claude/skills/godomaster/`.
- Keep exactly one copy of each reference in the canonical directory.
- Do not add a root npm distribution chain: root package-manager publishing metadata, root command-line wrappers, and root asset-copy scripts remain forbidden.
- An independent `mcp/` subpackage is allowed for the stdio server. It must consume the canonical skill directory, must not duplicate the skill content, and must not reintroduce root-level npm publishing or CLI wrappers. Its default behavior stays read-only; filesystem writes, engine execution, editor bridge operations, and process launch must remain behind explicit environment switches, project-root sandboxing, fixed commands/operations, and no arbitrary command/shell or arbitrary GDScript execution surface.

Before publishing, verify routing, versions, and channels:

```bash
# Version matrix, lockfile, README tags, and CHANGELOG: all must report 2.8.0
jq -r '.version' skill.json
jq -r '.version' .claude-plugin/plugin.json
jq -r '.metadata.version, .plugins[0].version' .claude-plugin/marketplace.json
jq -r '.version' mcp/package.json
jq -r '.version, .packages[""].version' mcp/package-lock.json
node scripts/validate-skill.mjs

# Every routed reference must exist and be assigned exactly once in lifecycle.json.
for ref in .claude/skills/godomaster/references/*.md; do
  test -f "$ref" || exit 1
done
test "$(find .claude/skills/godomaster/references -maxdepth 1 -name '*.md' | wc -l)" -eq 33
test -f .claude/skills/godomaster/lifecycle.json

# All installation channels must point at the canonical skill directory.
git grep -n '\.claude/skills/godomaster' -- README.md README.en.md install.sh .claude-plugin
```

## Content Guidelines

- All code examples use GDScript (Godot 4.x syntax)
- Follow official Godot naming conventions (snake_case for files, PascalCase for classes)
- Include verification checklists at the end of each reference
- Keep SKILL.md quick reference under 200 lines
- Detailed content goes in reference files
- State the exact Godot version used for validation; never imply an engine version was tested when it was not

## Git Workflow

1. Create a new branch: `git checkout -b feat/...` or `fix/...`
2. Commit changes
3. Push branch: `git push -u origin <branch>`
4. Create PR: `gh pr create`
