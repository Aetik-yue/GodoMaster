import assert from "node:assert/strict";
import test from "node:test";
import { buildIndex } from "../../src/index/build-index.js";
import {
  compareGodotVersions,
  getVersionInfo,
  normalizeGodotVersion,
  versionSupports,
} from "../../src/index/versions.js";
import { createKnowledgeFixture } from "./helpers.test.js";

test("Godot versions normalize without inventing support for 4.x", () => {
  assert.equal(normalizeGodotVersion("Godot 4.7.2.stable"), "4.7.2");
  assert.equal(normalizeGodotVersion("4.4.1-stable"), "4.4.1");
  assert.equal(normalizeGodotVersion("4.4.1.stable.official.954a8f2e6"), "4.4.1");
  assert.equal(normalizeGodotVersion("4.4.1.stable.mono"), "4.4.1");
  assert.equal(normalizeGodotVersion("4.7.2.stable.steam.ed1daf0bf"), "4.7.2");
  assert.equal(normalizeGodotVersion("4.5.dev1"), "4.5.dev1");
  assert.equal(normalizeGodotVersion("v4.4"), "4.4");
  assert.equal(normalizeGodotVersion(" 4.3 "), "4.3");
  assert.equal(normalizeGodotVersion("4.x"), null);
  assert.equal(normalizeGodotVersion("not a version"), null);
  assert.equal(compareGodotVersions("4.4", "4.4.0"), 0);
  assert.equal(compareGodotVersions("4.3.9", "4.4"), -1);
  assert.equal(compareGodotVersions("4.5.dev1", "4.5"), -1);
  assert.equal(versionSupports("4.4.1", "4.4"), true);
  assert.equal(versionSupports("4.3", "4.4"), false);
  assert.equal(versionSupports("4.5.dev1", "4.4"), false);
  assert.equal(versionSupports("4.x", "4.4"), null);
});

test("getVersionInfo separates documentation coverage from validation evidence", async (t) => {
  const fixture = await createKnowledgeFixture();
  t.after(fixture.cleanup);
  const index = await buildIndex(fixture.root);

  const current = getVersionInfo(index, { engineVersion: "4.3", capability: "@export_storage" });
  assert.equal(current.requestedEngineVersion, "4.3");
  assert.equal(current.documentationRange.requestedWithinRange, true);
  assert.equal(current.capabilities.length, 1);
  assert.equal(current.capabilities[0]?.supported, false);
  assert.equal(current.capabilities[0]?.status, "below_minimum");
  assert.match(current.capabilities[0]?.message ?? "", /normal exported property/);
  assert.equal(current.requestedVersionEvidence.length, 0);

  const newer = getVersionInfo(index, { engineVersion: "Godot 4.7.2.stable" });
  assert.equal(newer.documentationRange.requestedWithinRange, false);
  assert.equal(newer.requestedVersionEvidence.length, 1);
  assert.equal(newer.requestedVersionEvidence[0]?.status, "reported");
  assert.deepEqual(newer.validationSummary.reportedEngineVersions, ["4.7.2"]);
  assert.deepEqual(newer.validationSummary.verifiedEngineVersions, []);
  assert.ok(newer.warnings.some((warning) => warning.includes("outside the documented")));

  const upperSeriesPatch = getVersionInfo(index, { engineVersion: "4.6.1.stable" });
  assert.equal(upperSeriesPatch.documentationRange.requestedWithinRange, true);
  assert.equal(upperSeriesPatch.warnings.length, 0);

  const prerelease = getVersionInfo(index, { engineVersion: "4.5.dev1", capability: "@export_storage" });
  assert.equal(prerelease.requestedEngineVersion, "4.5.dev1");
  assert.equal(prerelease.documentationRange.requestedWithinRange, true);
  assert.equal(prerelease.capabilities[0]?.supported, false);
  assert.ok(prerelease.warnings.some((warning) => warning.includes("prerelease")));
});
