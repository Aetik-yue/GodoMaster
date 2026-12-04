import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { catalog } from "../src/index/catalog.js";
import { searchKnowledge } from "../src/index/search.js";
import { buildVerifiedSnapshot, IndexStore } from "../src/index-store.js";
import type { SkillIndex } from "../src/types.js";
import { createKnowledgeFixture } from "./knowledge/helpers.test.js";

test("IndexStore keeps one coherent snapshot and refreshes atomically", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const dataRoot = await mkdtemp(join(tmpdir(), "godomaster-index-data-"));
  t.after(() => rm(dataRoot, { recursive: true, force: true }));
  const templateUrl = join(dataRoot, "templates.json");
  const aliasesUrl = join(dataRoot, "aliases.json");
  const defaultTemplates = await readFile(new URL("../data/templates.json", import.meta.url), "utf8");
  await writeFile(templateUrl, defaultTemplates, "utf8");
  await writeFile(aliasesUrl, JSON.stringify({ version: 1, aliases: { cache: ["physics"] } }), "utf8");

  const store = await IndexStore.create({
    skillRoot: fixture.root,
    templateUrl: pathToFileURL(templateUrl),
    aliasesUrl: pathToFileURL(aliasesUrl),
  });
  const first = store.get();
  assert.ok(first.templates.length >= 6);
  assert.equal((await store.status()).stale, false);
  assert.ok(searchKnowledge(first, { query: "cache" }).total > 0);

  const referencePath = join(fixture.root, "references", "07-godot-physics.md");
  await writeFile(referencePath, `${await readFile(referencePath, "utf8")}\nFresh snapshot marker.\n`, "utf8");
  assert.equal((await store.status()).stale, true);
  assert.equal(store.get().references.find((reference) => reference.order === 7)?.content.includes("Fresh snapshot marker"), false);

  const [refreshed, concurrent] = await Promise.all([store.refresh(), store.refresh()]);
  assert.equal(refreshed.stale, false);
  assert.equal(concurrent.indexHash, refreshed.indexHash);
  assert.equal(store.get().references.find((reference) => reference.order === 7)?.content.includes("Fresh snapshot marker"), true);
  assert.notEqual(store.get().stats.indexHash, first.stats.indexHash);

  const changedTemplates = JSON.parse(defaultTemplates) as { templates: Array<{ title: string }> };
  const firstTemplate = changedTemplates.templates[0];
  assert.ok(firstTemplate);
  firstTemplate.title = "Updated After Snapshot";
  await writeFile(templateUrl, JSON.stringify(changedTemplates), "utf8");
  await writeFile(aliasesUrl, JSON.stringify({ version: 1, aliases: { cache: ["testing"] } }), "utf8");
  assert.equal((await store.status()).stale, true);
  assert.notEqual(catalog(store.get()).templates[0]?.title, "Updated After Snapshot");

  await store.refresh();
  assert.equal(catalog(store.get()).templates[0]?.title, "Updated After Snapshot");
  const refreshedSearch = searchKnowledge(store.get(), { query: "cache" });
  assert.ok(refreshedSearch.expandedTerms.includes("testing"));
  assert.ok(refreshedSearch.results.some((result) => result.referenceId === "17-godot-testing"));

  const beforeCorruption = store.get();
  await writeFile(templateUrl, "not json", "utf8");
  await assert.rejects(store.refresh(), /Required code templates could not be loaded/);
  assert.equal(store.get(), beforeCorruption);
  assert.equal((await store.status()).stale, true);
});

test("IndexStore tracks repository-level release metadata and publishes one freshness identity", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const repositoryRoot = await mkdtemp(join(tmpdir(), "godomaster-index-repository-"));
  t.after(() => rm(repositoryRoot, { recursive: true, force: true }));
  const skillRoot = join(repositoryRoot, ".claude", "skills", "godomaster");
  await mkdir(join(repositoryRoot, ".claude", "skills"), { recursive: true });
  await cp(fixture.root, skillRoot, { recursive: true });
  await rm(join(skillRoot, "skill.json"));
  await rm(join(skillRoot, "CHANGELOG.md"));
  await writeFile(join(repositoryRoot, "skill.json"), JSON.stringify({ name: "godomaster", version: "2.3.0" }), "utf8");
  await writeFile(join(repositoryRoot, "CHANGELOG.md"), "# Changelog\n\n## [2.3.0] - 2026-12-04\n\n- Initial metadata.\n", "utf8");

  const store = await IndexStore.create({ skillRoot });
  const initialStatus = await store.status();
  assert.equal(initialStatus.stale, false);
  assert.deepEqual(initialStatus, {
    ...store.get().freshness,
    releaseVersion: "2.3.0",
    indexHash: store.get().stats.indexHash,
    referenceCount: store.get().references.length,
    templateCount: store.get().templates.length,
    stale: false,
  });

  await writeFile(join(repositoryRoot, "skill.json"), JSON.stringify({ name: "godomaster", version: "2.4.0" }), "utf8");
  assert.equal((await store.status()).stale, true);
  assert.equal(store.get().release.version, "2.3.0");
  const refreshed = await store.refresh();
  assert.equal(refreshed.releaseVersion, "2.4.0");
  assert.equal(refreshed.stale, false);
  assert.equal(refreshed.sourceFingerprint, store.get().freshness.sourceFingerprint);
  assert.equal(refreshed.sourceFileCount, store.get().freshness.sourceFileCount);
});

test("IndexStore rejects schema-invalid alias data instead of publishing a degraded snapshot", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const aliasesUrl = join(fixture.root, "invalid-aliases.json");
  await writeFile(aliasesUrl, JSON.stringify({ version: 1, aliases: { broken: "not-an-array" } }), "utf8");
  await assert.rejects(
    IndexStore.create({ skillRoot: fixture.root, aliasesUrl: pathToFileURL(aliasesUrl) }),
    /Required search aliases could not be loaded/,
  );
});

test("IndexStore tracks added references and rejects corrupt lifecycle refreshes", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const store = await IndexStore.create({ skillRoot: fixture.root });
  const before = store.get();
  await writeFile(join(fixture.root, "references", "99-lifecycle-fixture.md"), "# Lifecycle Fixture\n\n## Verification Checklist\n\n- [ ] Fixture checklist item\n", "utf8");
  const lifecyclePath = join(fixture.root, "lifecycle.json");
  const lifecycle = JSON.parse(await readFile(lifecyclePath, "utf8"));
  lifecycle.stages[0].referenceIds.push("99-lifecycle-fixture");
  await writeFile(lifecyclePath, JSON.stringify(lifecycle), "utf8");
  assert.equal((await store.status()).stale, true);
  await store.refresh();
  assert.equal(store.get().references.length, before.references.length + 1);
  assert.equal(store.get().references.find((reference) => reference.id === "99-lifecycle-fixture")?.lifecycleStage, "foundation");

  const refreshed = store.get();
  await writeFile(lifecyclePath, "not json", "utf8");
  await assert.rejects(store.refresh(), /lifecycle.json contains invalid JSON/);
  assert.equal(store.get(), refreshed);
});

test("IndexStore fails closed on missing or contradictory lifecycle manifests", async (t) => {
  const missing = await createKnowledgeFixture();
  t.after(missing.cleanup);
  await rm(join(missing.root, "lifecycle.json"));
  await assert.rejects(IndexStore.create({ skillRoot: missing.root }), /Required lifecycle manifest/);

  const duplicate = await createKnowledgeFixture();
  t.after(duplicate.cleanup);
  const lifecyclePath = join(duplicate.root, "lifecycle.json");
  const lifecycle = JSON.parse(await readFile(lifecyclePath, "utf8"));
  lifecycle.stages.push({
    id: "duplicate",
    order: 1,
    name: { en: "Duplicate", zh: "重复" },
    description: { en: "Duplicate", zh: "重复" },
    entryEvidence: "x",
    exitEvidence: "x",
    referenceIds: [lifecycle.stages[0].referenceIds[0]],
  });
  await writeFile(lifecyclePath, JSON.stringify(lifecycle), "utf8");
  await assert.rejects(IndexStore.create({ skillRoot: duplicate.root }), /more than one stage/);
});

test("buildVerifiedSnapshot retries unstable sources and refuses to publish after repeated changes", async () => {
  let builds = 0;
  let fingerprintCalls = 0;
  const stable = await buildVerifiedSnapshot(
    async () => {
      builds += 1;
      return { build: builds } as unknown as SkillIndex;
    },
    async () => {
      fingerprintCalls += 1;
      return { fingerprint: fingerprintCalls === 1 ? "before" : "stable", fileCount: 1 };
    },
  );
  assert.equal(builds, 2);
  assert.equal(stable.source.fingerprint, "stable");

  let attempts = 0;
  await assert.rejects(
    buildVerifiedSnapshot(
      async () => ({ attempt: attempts } as unknown as SkillIndex),
      async () => {
        attempts += 1;
        return { fingerprint: `changing-${attempts}`, fileCount: 1 };
      },
      3,
    ),
    /changed repeatedly/,
  );
});
