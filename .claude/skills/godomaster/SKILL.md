---
name: godomaster
description: "GodoMaster — indie game lifecycle and Godot 4.3–4.6 guidance: concept, game design, prototyping, production, Godot implementation, QA, release, launch, live ops, accessibility, content pipelines, localization, AI, assets, and compliance. Use for planning, implementing, reviewing, shipping, or operating Godot games."
argument-hint: "[topic] [context]"
license: MIT
metadata:
  author: yanha
---

# GodoMaster

Use this skill across the indie-game lifecycle. It supplies stage-aware guidance and acceptance criteria; the official Godot plugin, native CLI, MCP, or human specialists supply real execution and professional review when present.

## Start Here

Establish only the context that changes the next decision:

1. **Stage:** concept, design, production, implementation, release, live, governance, or foundation.
2. **Product:** audience, core fantasy, platform, scope, team, budget, timeline, and monetization.
3. **Technical:** exact Godot version, GDScript or C#, 2D/3D, renderer, and existing architecture when relevant.
4. **Task:** requested outcome, constraints, risks, non-goals, and available evidence.
5. **Validation:** required review depth and who must approve design, legal, release, or operational decisions.

Read [00-workflow-and-versioning.md](references/00-workflow-and-versioning.md) first for stage gates and evidence rules. Then load the primary reference and only the companions needed for the task.

## Lifecycle Stages

| Stage | Main question | References |
|-------|---------------|------------|
| Foundation | Is the project context and validation boundary clear? | 00–02 |
| Concept | Is this game worth making and feasible? | 22 |
| Design | Is the core loop understood and prototyped? | 23–24 |
| Production | Can the team finish the agreed scope? | 25–28 |
| Implementation | Is the Godot change correct and supported? | 03–11, 13–16, 18–21 |
| Release | Is the candidate safe to ship and launch? | 12, 17, 29–30 |
| Live | Can the game be operated and improved safely? | 31 |
| Governance | Are rights, privacy, and platform obligations tracked? | 32 |

The canonical mapping lives in [lifecycle.json](lifecycle.json). Use the stage that matches the decision; not every task needs every stage.

## Sub-skill Routing

| Task | Primary reference | Typical companions |
|------|-------------------|--------------------|
| Workflow, versions, acceptance | `references/00-workflow-and-versioning.md` | 17 |
| New project, renderer, .gitignore | `references/01-godot-project-setup.md` | 00, 11, 12 |
| Editor navigation, debug tools | `references/02-godot-editor-mastery.md` | 13, 17 |
| GDScript code, patterns, types | `references/03-gdscript-pro.md` | 04, 17 |
| Scene tree, nodes, composition | `references/04-godot-nodes-scenes.md` | 03, 08 |
| Sprites, tilemaps, 2D lighting | `references/05-godot-2d-fundamentals.md` | 07, 08, 13 |
| 3D models, materials, environment | `references/06-godot-3d-fundamentals.md` | 07, 15, 20 |
| Collision, physics bodies, raycast | `references/07-godot-physics.md` | 03, 13 |
| Animation, tweens, state machines | `references/08-godot-animation.md` | 04, 20 |
| Menus, HUD, themes, layouts | `references/09-godot-ui-design.md` | 11, 19 |
| Music, SFX, audio buses | `references/10-godot-audio.md` | 01, 09 |
| Input mapping, gamepad, touch | `references/11-godot-input-system.md` | 01, 09 |
| Export, CI/CD, publishing | `references/12-godot-export-deploy.md` | 01, 13, 17 |
| Profiling, FPS, draw calls | `references/13-godot-performance.md` | 02, 17 |
| Save/load, JSON, config files | `references/14-godot-file-io.md` | 17, 18, 19 |
| Shaders, visual effects | `references/15-godot-shaders.md` | 06, 12, 13 |
| Multiplayer, RPC, synchronization | `references/16-godot-networking.md` | 07, 13, 17 |
| Unit, scene, integration tests | `references/17-godot-testing.md` | 00, 12 |
| Resources, @tool, plugins, GDExtension | `references/18-godot-architecture-tooling.md` | 03, 14, 21 |
| Localization, TranslationServer | `references/19-godot-localization.md` | 09, 14 |
| AI, behavior trees, utility AI | `references/20-godot-ai-behavior.md` | 04, 08, 13 |
| Asset pipeline, import plugins | `references/21-godot-asset-pipeline.md` | 01, 18 |
| Concept, audience, feasibility, scope | `references/22-game-concept-preproduction.md` | 23, 25 |
| Game design, progression, economy, balance | `references/23-game-design-balance.md` | 22, 24, 28 |
| Prototyping, playtests, vertical slices | `references/24-prototyping-vertical-slices.md` | 23, 25 |
| Production planning, milestones, scope control | `references/25-production-management-scope.md` | 22, 24 |
| Art, audio, narrative production | `references/26-art-audio-narrative-production.md` | 09, 10 |
| UX, onboarding, accessibility | `references/27-ux-accessibility.md` | 09, 11, 19 |
| Content schemas, data validation, pipelines | `references/28-content-pipelines-data-validation.md` | 14, 21 |
| QA strategy, release readiness, go/no-go | `references/29-qa-release-readiness.md` | 12, 17 |
| Storefront, marketing, launch, community | `references/30-launch-storefront-marketing-community.md` | 12, 29 |
| Live ops, analytics, monetization | `references/31-live-ops-analytics-monetization.md` | 16, 28 |
| Rights, licenses, privacy, compliance | `references/32-legal-rights-compliance.md` | 12, 21 |

## Default Workflow

1. **Detect:** identify the lifecycle stage, product context, technical context, and missing evidence.
2. **Route:** read the primary stage reference and only the companions needed for the decision.
3. **Produce:** make the smallest coherent artifact—decision, design, plan, implementation, build, or operational change.
4. **Validate:** run the stage-appropriate review, test, playtest, audit, or specialist approval.
5. **Report:** state what changed, what actually ran, evidence, limitations, owners, and rollback.

Use version-sensitive APIs only when the detected engine supports them. When no execution tool is available, provide commands and expected results but explicitly say the work was not run.

## Definition of Done

A task is complete only when the response includes:

- **Context:** lifecycle stage, audience/scope assumptions, and technical context when relevant.
- **Change summary:** the artifact or system changed and why.
- **Validation:** reviews, commands, tests, playtests, or approvals actually completed and their results.
- **Evidence:** logs, screenshots, test output, decisions, or an explicit “not run” statement.
- **Limitations:** unverified behavior, specialist-review needs, and follow-up work.
- **Rollback:** how to revert or disable the change when it affects scope, data, releases, or operations.

For authoritative API details, use the documentation matching the installed version: https://docs.godotengine.org/ .
