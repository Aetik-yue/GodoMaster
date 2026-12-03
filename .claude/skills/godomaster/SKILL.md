---
name: godomaster
description: "GodoMaster — Godot 4.3–4.6 game development intelligence and workflow: GDScript, scenes, 2D/3D, physics, animation, UI, audio, input, shaders, networking, performance, export, persistence, testing, localization, AI, assets, and tooling. Use for implementing, reviewing, debugging, optimizing, or validating Godot work."
argument-hint: "[topic] [context]"
license: MIT
metadata:
  author: yanha
---

# GodoMaster

Use this skill for Godot implementation and review. It supplies version-aware guidance and acceptance criteria; the official Godot plugin, native CLI, or an available MCP supplies real project execution when present.

## Start Here

Before changing code, establish the minimum context. Ask only for missing facts that affect the solution:

1. **Engine:** exact Godot version and whether the project uses GDScript or C#.
2. **Target:** 2D or 3D, renderer, deployment platforms, and current project stage.
3. **Task:** requested behavior, constraints, reproduction steps, and non-goals.
4. **Validation:** available runtime/tools and the user's required level of testing.

Read [00-workflow-and-versioning.md](references/00-workflow-and-versioning.md) first for version gates, execution boundaries, and the definition of done. Then load the primary reference and at most two companion references; do not load the whole library by default.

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

## Default Workflow

1. **Detect:** inspect `project.godot`, existing scenes/scripts, and the installed engine version before proposing APIs.
2. **Route:** read the primary reference and only the companions needed for the task.
3. **Implement:** make the smallest coherent change that preserves existing project conventions.
4. **Validate:** run the reference checklist at the appropriate depth—parser check, headless test, scene run, visual inspection, or export smoke test.
5. **Report:** state what changed, what actually ran, the evidence, known limitations, and rollback notes.

Use version-sensitive APIs only when the detected engine supports them. When no execution tool is available, provide commands and expected results but explicitly say the code was not run.

## Definition of Done

A task is complete only when the response includes:

- **Context:** engine version, renderer/platform assumptions, and scope.
- **Change summary:** files or systems changed and why.
- **Validation:** commands/tests actually executed and their results.
- **Evidence:** logs, screenshots, test output, or an explicit “not run” statement.
- **Limitations:** unverified behavior, compatibility risks, and follow-up work.
- **Rollback:** how to revert or disable the change when it affects persistent data or project configuration.

For authoritative API details, use the documentation matching the installed version: https://docs.godotengine.org/ .
