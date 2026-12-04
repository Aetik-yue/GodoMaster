import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface KnowledgeFixture {
  root: string;
  cleanup: () => Promise<void>;
}

const SKILL = `---
name: godomaster
description: "Godot 4.3–4.6 knowledge fixture"
---

# GodoMaster Fixture

## Sub-skill Routing

| Task | Primary reference | Typical companions |
|------|-------------------|--------------------|
| Workflow, versions, acceptance | \`references/00-workflow-and-versioning.md\` | 17 |
| Collision, physics bodies, raycast | \`references/07-godot-physics.md\` | 03, 17 |
| Unit, scene, integration tests | \`references/17-godot-testing.md\` | 00, 12 |
| GDScript code, patterns, types | \`references/03-gdscript-pro.md\` | 04, 17 |
`;

const WORKFLOW = `---
name: workflow
description: "Version gates and acceptance workflow."
---

# Workflow, Versioning, and Acceptance

## Scope and Source of Truth

- Supported documentation range: **Godot 4.3–4.6**.
- A documented version is not automatically a verified version.

## Version Gate

| Capability | Minimum version | 4.3 fallback | Verification required |
|------------|-----------------|--------------|----------------------|
| \`@export_storage\` | 4.4 | Use a normal exported property | Parser/compile |
| NavigationAgent avoidance | 4.4 | Disable built-in avoidance | Navigation scene test |
| Shader preprocessor directives | Version-sensitive | Expand code manually | Shader compile on each renderer |

## Execution Boundary

\`\`\`text
# Not a real heading:
## Fake Heading In Fence
- [ ] Not a real checklist item
\`\`\`

## Related References

- [Physics](07-godot-physics.md)
- [Testing](17-godot-testing.md)

## Verification Checklist

- [ ] The installed Godot version was detected or explicitly assumed.
- [ ] Version-sensitive APIs have a supported fallback (if needed).
- [ ] Navigation avoidance is tested on Godot 4.4+.
- [ ] The final report states what actually ran.
`;

const PHYSICS = `---
name: godot-physics
description: "Implement collision, physics bodies, and raycasting for Godot games."
triggers:
  - "physics"
  - "collision"
---

# Godot Physics

Implement physics systems for 2D and 3D games.

## Collision Layers

### How They Work

Collision masks decide which layers a body detects.

\`\`\`gdscript
extends CharacterBody2D

func _physics_process(delta: float) -> void:
    move_and_slide()
\`\`\`

## Related References

- [Workflow](00-workflow-and-versioning.md)
- [GDScript](03-gdscript-pro.md)

## Verification Checklist

- [ ] Collision layers and masks are configured.
- [ ] Raycast checks use the intended mask.
- [ ] Visible collision shapes are enabled for debugging (optional).
- [ ] Physics behavior was checked in a running scene.
`;

const GDSCRIPT = `---
name: gdscript-pro
description: "GDScript patterns, types, and parser checks."
---

# GDScript Pro

## Typed Dictionaries

Use typed dictionaries on Godot 4.4+.

\`\`\`gdscript
var stats: Dictionary[String, int] = {"health": 10}
\`\`\`

## Verification Checklist

- [ ] GDScript parses without errors.
- [ ] Types are explicit where they improve clarity.
`;

const TESTING = `---
name: godot-testing
description: "Unit, scene, integration, and runtime tests."
---

# Godot Testing

## Test Layers

Use the lightest meaningful test.

## Verification Checklist

- [ ] Pure logic has unit tests.
- [ ] Scene lifecycle behavior has a scene test.
- [ ] Test output is recorded in the final report.
`;

export async function createKnowledgeFixture(): Promise<KnowledgeFixture> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-knowledge-"));
  await mkdir(join(root, "references"), { recursive: true });
  await writeFile(join(root, "SKILL.md"), SKILL, "utf8");
  await writeFile(
    join(root, "lifecycle.json"),
    JSON.stringify({
      schemaVersion: 1,
      stages: [{
        id: "foundation",
        order: 0,
        name: { en: "Foundation", zh: "基础" },
        description: { en: "Fixture foundation", zh: "测试基础" },
        entryEvidence: "Fixture",
        exitEvidence: "Fixture",
        referenceIds: [
          "00-workflow-and-versioning",
          "03-gdscript-pro",
          "07-godot-physics",
          "17-godot-testing",
        ],
      }],
    }),
    "utf8",
  );
  await writeFile(
    join(root, "skill.json"),
    JSON.stringify({
      name: "godomaster",
      displayName: "GodoMaster Fixture",
      description: "Godot 4.3–4.6 fixture",
      version: "2.1.0",
    }),
    "utf8",
  );
  await writeFile(
    join(root, "CHANGELOG.md"),
    `# Changelog

## [2.1.0] - 2026-12-02

### Validation

- Corrected physics examples parse with Godot 4.7.2.stable.
- Godot 4.3–4.6 engine behavior was not independently exercised in this release.
`,
    "utf8",
  );
  await writeFile(join(root, "references", "00-workflow-and-versioning.md"), WORKFLOW, "utf8");
  await writeFile(join(root, "references", "03-gdscript-pro.md"), GDSCRIPT, "utf8");
  await writeFile(join(root, "references", "07-godot-physics.md"), PHYSICS, "utf8");
  await writeFile(join(root, "references", "17-godot-testing.md"), TESTING, "utf8");

  return {
    root,
    cleanup: () => rm(root, { recursive: true, force: true }),
  };
}
