import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildIndex } from "../src/index/build-index.js";
import { inspectProjectStatic } from "../src/static-project.js";
import { createKnowledgeFixture } from "./knowledge/helpers.test.js";

async function project(t: test.TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "godomaster-static-pagination-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "scripts"));
  await writeFile(join(root, "project.godot"), "config_version=5\n");
  await writeFile(join(root, "scripts", "a.gd"), 'preload("res://missing-a.tscn")\npreload("res://missing-b.tscn")\n');
  await writeFile(join(root, "scripts", "b.gd"), 'load("res://missing-c.tscn")\n');
  return root;
}

test("static findings support deterministic filters and offsets", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  const root = await project(t);

  const first = await inspectProjectStatic(root, index, "4.4", {
    status: "fail",
    ruleId: "resource.load.missing",
    file: "scripts/a.gd",
    includePasses: false,
    limit: 1,
  });
  const second = await inspectProjectStatic(root, index, "4.4", {
    status: "fail",
    ruleId: "resource.load.missing",
    file: "scripts/a.gd",
    includePasses: false,
    limit: 1,
    offset: first.nextOffset,
  });
  assert.equal(first.totalFindings, 2);
  assert.equal(first.returnedFindingCount, 1);
  assert.equal(first.nextOffset, 1);
  assert.equal(first.summary.fail, 2);
  assert.equal(first.pageSummary.fail, 1);
  assert.equal(second.findings.length, 1);
  assert.equal(second.nextOffset, undefined);
  assert.notEqual(first.findings[0]?.evidence, second.findings[0]?.evidence);
  assert.equal(first.resultFingerprint, second.resultFingerprint);

  const beyond = await inspectProjectStatic(root, index, "4.4", { offset: 999 });
  assert.equal(beyond.findings.length, 0);
  assert.equal(beyond.returnedFindingCount, 0);
  assert.equal(beyond.omittedFindingCount, beyond.totalFindings);
});

test("static result fingerprint changes when scanned project content changes", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  const root = await project(t);
  const before = await inspectProjectStatic(root, index, "4.4", { includePasses: false });
  await writeFile(join(root, "scripts", "a.gd"), 'preload("res://missing-a.tscn")\npreload("res://missing-b.tscn")\n# changed\n');
  const after = await inspectProjectStatic(root, index, "4.4", { includePasses: false });
  assert.notEqual(after.resultFingerprint, before.resultFingerprint);
});

test("static result fingerprint includes engine-version rule inputs", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  const root = await project(t);
  await writeFile(join(root, "scripts", "a.gd"), "@export_storage var value: int\n");
  const older = await inspectProjectStatic(root, index, "4.3", { includePasses: true });
  const newer = await inspectProjectStatic(root, index, "4.4", { includePasses: true });
  assert.notEqual(older.resultFingerprint, newer.resultFingerprint);
  assert.equal(older.findings.find((finding) => finding.ruleId === "version.sensitive_api")?.status, "fail");
  assert.equal(newer.findings.find((finding) => finding.ruleId === "version.sensitive_api")?.status, "pass");
});

test("static pagination advances past an individually oversized finding", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);
  const root = await project(t);
  await writeFile(join(root, "project.godot"), `config_version=5\n\n[application]\nrun/main_scene="${"x".repeat(30_000)}"\n`);
  await rm(join(root, "scripts", "b.gd"));
  await writeFile(join(root, ".gitignore"), ".godot/\n*.import\nexport_presets.cfg\n");
  await writeFile(join(root, "scripts", "a.gd"), 'load("res://scenes/" + "dynamic.tscn")\n');
  const first = await inspectProjectStatic(root, index, "4.4", { limit: 1 });
  assert.equal(first.findings.length, 0);
  assert.equal(first.nextOffset, 1);
  assert.equal(first.omittedFindingCount, first.totalFindings);
  assert.ok(first.omittedFindingCount > 1);
  assert.equal(first.resultTruncation.characterLimitReached, true);
  const second = await inspectProjectStatic(root, index, "4.4", { limit: 1, offset: first.nextOffset });
  assert.equal(second.findings.length, 1);
  assert.equal(second.nextOffset, 2);
});
