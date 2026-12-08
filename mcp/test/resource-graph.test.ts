import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inspectResourceGraph } from "../src/tools/resource-graph.js";

test("inspectResourceGraph builds scene/script dependencies, missing paths, and cycles", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scenes"), { recursive: true });
  await mkdir(join(project, "scripts"), { recursive: true });
  await mkdir(join(project, "ui"), { recursive: true });
  await mkdir(join(project, "autoload"), { recursive: true });
  await mkdir(join(project, "data"), { recursive: true });

  await writeFile(
    join(project, "project.godot"),
    'config_version=5\n\n[application]\nrun/main_scene="res://scenes/main.tscn"\n\n[autoload]\nGame="*res://autoload/game.gd"\n',
  );
  await writeFile(
    join(project, "scenes/main.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="Script" path="res://scripts/main.gd" id="1"]\n[ext_resource type="PackedScene" path="res://ui/missing_panel.tscn" id="2"]\n',
  );
  await writeFile(
    join(project, "ui/panel.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="PackedScene" path="res://scenes/main.tscn" id="1"]\n',
  );
  await writeFile(
    join(project, "scripts/main.gd"),
    'extends Node\nconst Panel = preload("res://ui/panel.tscn")\nconst Missing = load("res://data/missing.tres")\nconst Config = ResourceLoader.load("res://data/config.tres")\n@export_file("res://data/level.json") var level\n',
  );
  await writeFile(join(project, "autoload/game.gd"), "extends Node\n");
  await writeFile(join(project, "data/config.tres"), "[gd_resource format=3]\n");

  const graph = await inspectResourceGraph(project);
  assert.ok(graph.nodes.some((node) => node.path === "res://scenes/main.tscn" && node.kind === "scene" && node.exists));
  assert.ok(graph.nodes.some((node) => node.path === "res://ui/panel.tscn" && node.exists));
  assert.ok(graph.edges.some((edge) => edge.from === "res://scenes/main.tscn" && edge.to === "res://scripts/main.gd"));
  assert.ok(graph.edges.some((edge) => edge.from === "res://scripts/main.gd" && edge.kind === "preload"));
  assert.ok(graph.roots.some((root) => root.kind === "main_scene" && root.path === "res://scenes/main.tscn"));
  assert.ok(graph.roots.some((root) => root.kind === "autoload" && root.path === "res://autoload/game.gd"));
  assert.ok(graph.missing.some((item) => item.path === "res://ui/missing_panel.tscn"));
  assert.ok(graph.missing.some((item) => item.path === "res://data/missing.tres"));
  assert.ok(graph.missing.some((item) => item.path === "res://data/level.json"));
  assert.ok(graph.cycles.some((cycle) => cycle.includes("res://scenes/main.tscn") && cycle.includes("res://ui/panel.tscn")));
  assert.equal(graph.stats.missingCount >= 3, true);
  assert.equal(graph.stats.cycleCount >= 1, true);
});
