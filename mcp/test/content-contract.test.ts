import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildIndex } from "../src/index/build-index.js";
import type { ReferenceDoc, Section } from "../src/types.js";

const skillRoot = fileURLToPath(new URL("../../.claude/skills/godomaster", import.meta.url));
const index = await buildIndex(skillRoot);

function getReference(referenceId: string): ReferenceDoc {
  const reference = index.references.find((candidate) => candidate.id === referenceId);
  assert.ok(reference, `missing canonical reference ${referenceId}`);
  return reference;
}

function getSection(referenceId: string, heading: string): Section {
  const matches = getReference(referenceId).sections.filter((section) => section.heading === heading);
  assert.equal(matches.length, 1, `expected one ${heading} section in ${referenceId}`);
  const section = matches[0];
  assert.ok(section);
  return section;
}

function sectionCode(referenceId: string, heading: string): string {
  return getSection(referenceId, heading).codeBlocks.map((block) => block.content).join("\n\n");
}

function indexedCode(): string {
  const blocks = index.references.flatMap((reference) =>
    reference.sections.flatMap((section) =>
      section.codeBlocks.map((block) => ({ referenceId: reference.id, block })),
    ),
  );
  const uniqueBlocks = new Map(blocks.map(({ referenceId, block }) => [`${referenceId}:${block.lineStart}`, block]));
  return [...uniqueBlocks.values()].map((block) => block.content).join("\n\n");
}

function assertSingleClassDefinition(className: string, referenceId: string): void {
  const definitions = indexedCode().match(new RegExp(`^class_name\\s+${className}\\s*$`, "gm")) ?? [];
  assert.equal(definitions.length, 1, `${className} must have exactly one authoritative class_name definition`);
  const canonical = sectionCode(referenceId, className === "StateMachine" ? "State Machine" : canonicalHeading(className));
  assert.match(canonical, new RegExp(`^class_name\\s+${className}\\s*$`, "m"));
}

function canonicalHeading(className: string): string {
  switch (className) {
    case "State":
      return "State Machine";
    case "ObjectPool":
      return "Object Pooling";
    case "Hurtbox":
      return "Hitbox/Hurtbox System";
    case "HealthComponent":
      return "Health Component";
    case "ItemData":
      return "Defining a Custom Resource";
    default:
      throw new Error(`No canonical heading configured for ${className}`);
  }
}

test("StateMachine has one canonical definition with a consistent State lifecycle contract", () => {
  assertSingleClassDefinition("StateMachine", "03-gdscript-pro");
  assertSingleClassDefinition("State", "03-gdscript-pro");
  const code = sectionCode("03-gdscript-pro", "State Machine");
  assert.match(code, /^class_name StateMachine\nextends Node$/m);
  assert.match(code, /^class_name State\nextends Node$/m);
  assert.match(code, /signal state_changed\(old_state: StringName, new_state: StringName\)/);
  assert.match(code, /@export var initial_state: State/);
  assert.match(code, /var states: Dictionary = \{\}/);
  assert.match(code, /func _ready\(\) -> void:/);
  assert.match(code, /func _process\(delta: float\) -> void:/);
  assert.match(code, /func _physics_process\(delta: float\) -> void:/);
  assert.match(code, /func transition_to\(new_state_name: StringName\) -> void:/);
  assert.match(code, /if child is State:/);
  assert.match(code, /child\.state_machine = self/);
  assert.match(code, /if new_state == null or new_state == current_state:/);
  assert.match(code, /state_changed\.emit\(old_state\.name, new_state\.name\)/);
  for (const method of ["enter", "exit", "update", "physics_update"]) {
    assert.match(code, new RegExp(`func ${method}\\(`));
  }

  const behaviorCode = sectionCode("20-godot-ai-behavior", "State Machines for AI");
  assert.match(behaviorCode, /@onready var state_machine(?:: StateMachine)?\s*(?:=|:=)\s*\$StateMachine/);
  assert.match(behaviorCode, /state_machine\.transition_to\(&"dead"\)/);
  assert.match(behaviorCode, /state_machine\.transition_to\(&"patrol"\)/);
});

test("ObjectPool has one canonical performance implementation that does not use visibility as availability", () => {
  assertSingleClassDefinition("ObjectPool", "13-godot-performance");
  const code = sectionCode("13-godot-performance", "Object Pooling");
  assert.match(code, /^class_name ObjectPool\nextends Node$/m);
  assert.match(code, /@export var scene: PackedScene/);
  assert.match(code, /@export var pool_size := 50/);
  assert.match(code, /var available: Array\[Node\] = \[\]/);
  assert.match(code, /var in_use: Array\[Node\] = \[\]/);
  assert.match(code, /func acquire\(\) -> Node:/);
  assert.match(code, /func release\(obj: Node\) -> bool:/);
  assert.match(code, /obj = available\.pop_back\(\)/);
  assert.match(code, /in_use\.append\(obj\)/);
  assert.match(code, /in_use\.remove_at\(index\)/);
  assert.match(code, /available\.append\(obj\)/);
  assert.match(code, /Node\.PROCESS_MODE_DISABLED/);
  assert.match(code, /Node\.PROCESS_MODE_INHERIT/);
  assert.doesNotMatch(code, /if[^\n]*\bvisible\b/);
});

test("Hurtbox has one canonical physics definition and matching hit and projectile usage", () => {
  assertSingleClassDefinition("Hurtbox", "07-godot-physics");
  const code = sectionCode("07-godot-physics", "Hitbox/Hurtbox System");
  assert.match(code, /^class_name Hitbox\nextends Area2D$/m);
  assert.match(code, /^class_name Hurtbox\nextends Area2D$/m);
  assert.match(code, /@export var damage := 10/);
  assert.match(code, /@export var knockback_force := 200\.0/);
  assert.match(code, /signal hurt\(damage: int, knockback: Vector2\)/);
  assert.match(code, /area_entered\.connect\(_on_area_entered\)/);
  assert.match(code, /if area is Hitbox:/);
  assert.match(code, /hurt\.emit\(area\.damage, knockback_dir \* area\.knockback_force\)/);

  const projectileCode = sectionCode("07-godot-physics", "Projectiles");
  assert.match(projectileCode, /if area is Hurtbox:/);
  assert.match(projectileCode, /area\.hurt\.emit\(damage, direction \* knockback_force\)/);
  assert.doesNotMatch(indexedCode(), /signal hurt\(damage: int\)/);
});

test("HealthComponent has one canonical component definition and compatible test usage", () => {
  assertSingleClassDefinition("HealthComponent", "04-godot-nodes-scenes");
  const code = sectionCode("04-godot-nodes-scenes", "Health Component");
  assert.match(code, /^class_name HealthComponent\nextends Node$/m);
  assert.match(code, /^signal died$/m);
  assert.match(code, /signal health_changed\(current: int, max_health: int\)/);
  assert.match(code, /@export var max_health := 100/);
  assert.match(code, /var current_health: int/);
  assert.match(code, /current_health = max_health/);
  assert.match(code, /func take_damage\(amount: int\) -> void:/);
  assert.match(code, /func heal\(amount: int\) -> void:/);
  assert.match(code, /current_health = clampi\(current_health - amount, 0, max_health\)/);
  assert.match(code, /current_health = clampi\(current_health \+ amount, 0, max_health\)/);
  assert.match(code, /health_changed\.emit\(current_health, max_health\)/);
  assert.match(code, /died\.emit\(\)/);

  const testCode = sectionCode("17-godot-testing", "Basic Test Suite Structure");
  assert.match(testCode, /var health_comp: HealthComponent/);
  assert.match(testCode, /health_comp = HealthComponentScene\.instantiate\(\)/);
  assert.match(testCode, /health_comp\.take_damage\(30\)/);
  assert.match(testCode, /health_comp\.take_damage\(100\)/);
  assert.match(testCode, /is_emitted\("died"\)/);
});

test("ItemData has one canonical Resource definition and compatible injection usage", () => {
  assertSingleClassDefinition("ItemData", "18-godot-architecture-tooling");
  const definition = sectionCode("18-godot-architecture-tooling", "Defining a Custom Resource");
  assert.match(definition, /^class_name ItemData\nextends Resource$/m);
  assert.match(definition, /@export var name: String = "Generic Item"/);
  assert.match(definition, /@export var icon: Texture2D/);
  assert.match(definition, /@export var max_stack: int = 99/);
  assert.match(definition, /@export var damage: int = 0/);
  assert.match(definition, /func get_description\(\) -> String:/);

  const usage = sectionCode("18-godot-architecture-tooling", "Injecting Resources into Nodes");
  assert.match(usage, /@export var weapon_data: ItemData/);
  assert.match(usage, /weapon_data\.get_description\(\)/);
});
