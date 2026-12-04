# Workflow, Versioning, and Acceptance

This document is the cross-domain contract for GodoMaster. Read it before using a specialized reference.

## Scope and Source of Truth

- Documented Godot range: **4.3–4.6**. Verified range: only engine versions explicitly recorded by a test run, CI job, or release note.
- Lifecycle coverage is defined by `lifecycle.json`: foundation, concept, design, production, implementation, release, live, and governance.
- Business, marketing, community, analytics, and legal documents provide general workflow guidance, not live market data or professional advice.
- The skill source of truth is `.claude/skills/godomaster/` in the repository.
- Claude Plugin Marketplace, Shell installation, manual installation, and MCP consume the same canonical tree. Do not create a second content copy.

## Version Gate

Start every implementation by detecting the installed engine and reading `project.godot`. Do not silently upgrade or migrate an existing project.

| Capability | Minimum version | 4.3 fallback | Verification required |
|------------|-----------------|--------------|----------------------|
| TileMapLayer and TileMapPattern | 4.3 | Not applicable | Import plus scene inspection |
| `@export_storage` | 4.4 | Use a normal exported property or an explicit editor-only wrapper | Parser/compile |
| NavigationAgent avoidance | 4.4 | Disable built-in avoidance or implement project-specific steering | Navigation scene test |
| Typed nested dictionaries | 4.4 | Use `Dictionary` with runtime validation | Parser/compile |
| Tween chaining without backslashes | 4.x | Store the `PropertyTweener` before configuring it | Parser/compile |
| Shader preprocessor directives | Version-sensitive | Expand code manually when unsupported | Shader compile on each renderer |
| Export templates and platform flags | Engine and platform dependent | Use the installed version's preset and template | Export smoke test |

Rules:

1. Mark every version-sensitive example with its minimum version.
2. Prefer APIs available in the detected version over examples from a newer release.
3. Check third-party addon compatibility separately from engine compatibility.
4. If a feature cannot be verified, label it **unverified** and provide a fallback or a test command.
5. Never infer that “4.x” means every 4.x release supports the same API.

## Execution Boundary

GodoMaster is the knowledge and decision layer. Execution may come from:

- the official Godot plugin or native Godot CLI;
- an available Godot MCP integration;
- project tests and CI;
- the user's editor and manual playtesting.

Preferred loop when execution tools exist:

```text
inspect project → implement → import/check → run → observe → fix → regression check
```

When execution tools do not exist:

```text
inspect supplied files → propose implementation → provide exact commands → state “not run”
```

Do not claim that a scene was opened, a game was played, a shader compiled, or an export succeeded unless the corresponding action actually occurred.

## Task Workflow

### 1. Intake

Collect only context that changes the next decision:

- lifecycle stage and current project stage;
- audience, core fantasy, scope, team, budget, timeline, and monetization when relevant;
- exact Godot version, GDScript or C#, 2D/3D, renderer, and target platforms for technical work;
- existing architecture, content ownership, and reproduction steps for bugs;
- required review depth and the person or role responsible for approval.

If critical context is missing, ask once or proceed with clearly labeled assumptions.

### 2. Route

Read one primary reference and only the companions needed for the decision. Examples:

- Save system: 14 + 17 + 18.
- Gameplay AI: 20 + 04 + 08.
- Shader effect: 15 + 06 + 12.
- Plugin/tooling: 18 + 21 + 17.
- Concept decision: 22 + 23 + 25.
- Release readiness: 29 + 12 + 17.
- Launch plan: 30 + 12 + 29.

### 3. Implement

- Preserve existing naming, scene structure, and architectural conventions.
- Prefer editable `.tscn` content for level design and major scene structure.
- Separate editor-visible content from runtime-generated content.
- Keep examples and production changes minimal and internally consistent.
- State whether an API belongs to custom code, a named addon, or the engine.

### 4. Validate

Choose the lightest meaningful checks, then deepen them for risky systems:

1. **Document/design/market review:** concept, GDD, scope, positioning, and production artifacts.
2. **Legal/compliance review:** rights, privacy, ratings, contracts, and platform policy with qualified reviewers.
3. **Parser/compile:** GDScript and shaders.
4. **Unit:** pure logic such as health, migration, scoring, and serialization.
5. **Scene/integration:** physics, navigation, UI, input, and lifecycle behavior.
6. **Runtime/visual:** actual game window, screenshots, and playtesting.
7. **Export smoke:** target platform launches and reaches the main scene.
8. **Release readiness:** QA evidence, store assets, support, rollback, and go/no-go approval.
9. **Performance regression:** fixed scene, device, resolution, and metric.

A successful process launch is not visual acceptance. Clean logs are not proof of gameplay correctness. A completed document is not proof of market fit or legal compliance.

### 5. Report

Use this completion contract:

```text
Context
Lifecycle stage / audience / scope / technical assumptions

Change
Artifact, decision, files, or systems changed and why

Validation
Commands/tests actually run and observed results

Evidence
Logs, screenshots, test output, or “not run”

Limitations
Unverified behavior and compatibility risks

Rollback
Revert/disable steps, especially for saves and project settings
```

## Debugging Loop

For non-trivial bugs, use a reproducible loop:

1. Capture the exact reproduction and expected behavior.
2. Reduce to the smallest scene or script that still fails.
3. Form one explicit hypothesis.
4. Change one variable at a time.
5. Compare logs, state, or performance metrics.
6. Add a regression test when the behavior is stable and important.
7. Record the root cause and the validation evidence.

## Example Contract

- Prefer complete, parseable examples over fragments that look complete.
- Mark pseudocode explicitly and define required interfaces or classes.
- Keep one authoritative implementation for shared concepts such as `ObjectPool`, `StateMachine`, and `HealthComponent`; link to it instead of maintaining conflicting copies.
- Use the same field and signal names across examples that are intended to compose.
- Distinguish custom behavior-tree contracts from third-party addon APIs.
- Do not use continuation backslashes in GDScript.

## Maintenance Rules

- Keep `SKILL.md` under 200 lines.
- Route every file in `references/` exactly once from `SKILL.md`.
- Assign every reference to exactly one lifecycle stage in `lifecycle.json`.
- End every reference with a non-empty `## Verification Checklist`.
- Place `## Related References` immediately before the checklist when present.
- Update the routing table and lifecycle manifest whenever a reference is added, renamed, removed, or reassigned.
- Keep `skill.json.version` as the version source; CI checks schema-required copies in plugin manifests and the independent `mcp/package.json` package version.
- Record release-level changes in `CHANGELOG.md` and avoid claiming unperformed engine validation.

## Related References

- [Project setup](01-godot-project-setup.md)
- [GDScript](03-gdscript-pro.md)
- [Physics](07-godot-physics.md)
- [UI design](09-godot-ui-design.md)
- [File I/O](14-godot-file-io.md)
- [Shaders](15-godot-shaders.md)
- [Networking](16-godot-networking.md)
- [Testing](17-godot-testing.md)
- [Localization](19-godot-localization.md)
- [AI behavior](20-godot-ai-behavior.md)

## Verification Checklist

- [ ] The lifecycle stage and relevant product context were established.
- [ ] The installed Godot version was detected or explicitly assumed when technical work is involved.
- [ ] Only relevant references were loaded.
- [ ] Version-sensitive APIs have a supported fallback or a clear requirement.
- [ ] Custom code and third-party plugin APIs are distinguishable.
- [ ] Validation depth matches the risk of the change.
- [ ] The final report states what actually ran and what remains unverified.
