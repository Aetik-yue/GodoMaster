# Changelog

All notable changes to GodoMaster are documented in this file.

## [Unreleased]

### Added

- Added a read-only stdio MCP MVP with canonical knowledge search, reference resources, version evidence, static project inspection, acceptance planning, and six curated code templates.
- Added MCP stdio integration, path-safety, read-only invariance, and cross-platform CI coverage.

### Changed

- Added concrete MCP output schemas and `schemaVersion: 1` to every tool response.
- Added project-root sandboxing with an explicit opt-in override and Windows case-insensitive protected-path checks.
- Added static-audit summaries, coverage, omitted-finding counts, and stricter result limits.
- Made acceptance `validationDepth` affect required-depth markers and ordering without dropping checklist items.
- Extended the save template to concatenate canonical JSON helpers with the save manager.

### Fixed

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
