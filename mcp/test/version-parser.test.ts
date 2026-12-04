import assert from "node:assert/strict";
import test from "node:test";
import {
  compareGodotVersions,
  isGodotVersionPrerelease,
  normalizeGodotVersion,
  parseDocumentationRange,
  parseGodotVersion,
  versionSupports,
} from "../src/godot/version.js";

const validVersions = [
  ["4.4", "4.4"],
  ["4.4.stable", "4.4"],
  ["4.4.stable.official.abc12345", "4.4"],
  ["4.4.stable.mono", "4.4"],
  ["4.4.1-stable", "4.4.1"],
  ["4.7.2.stable.steam.ed1daf0bf", "4.7.2"],
  ["Godot v4.5.dev1", "4.5.dev1"],
  ["4.5.rc2", "4.5.rc2"],
] as const;

test("shared Godot parser accepts documented stable and prerelease forms", () => {
  for (const [input, expected] of validVersions) {
    assert.equal(normalizeGodotVersion(input), expected, input);
    assert.equal(parseGodotVersion(input)?.normalized, expected, input);
  }
});

test("shared Godot parser rejects malformed and unknown versions", () => {
  for (const input of ["", "4", "4.", "4.4.garbage", "4.4.1.stable.official.short", "Godot version 4.4.1", "4.4.1.2"]) {
    assert.equal(normalizeGodotVersion(input), null, input);
  }
});

test("shared Godot comparison keeps prereleases below stable releases", () => {
  assert.equal(compareGodotVersions("4.4.dev1", "4.4"), -1);
  assert.equal(compareGodotVersions("4.4.rc2", "4.4"), -1);
  assert.equal(compareGodotVersions("4.4.alpha2", "4.4.beta1"), -1);
  assert.equal(compareGodotVersions("4.4.beta1", "4.4.rc1"), -1);
  assert.equal(compareGodotVersions("4.4.1", "4.4"), 1);
  assert.equal(compareGodotVersions("4.4.stable.official.abc12345", "4.4"), 0);
  assert.equal(compareGodotVersions("4.4.garbage", "4.4"), null);
});

test("version gates reject prereleases for stable minimums", () => {
  assert.equal(versionSupports("4.4", "4.4"), true);
  assert.equal(versionSupports("4.4.1", "4.4"), true);
  assert.equal(versionSupports("4.4.dev1", "4.4"), false);
  assert.equal(versionSupports("4.3.stable", "4.4"), false);
  assert.equal(versionSupports("4.4.garbage", "4.4"), null);
  assert.equal(isGodotVersionPrerelease("4.5.rc2"), true);
  assert.equal(isGodotVersionPrerelease("4.5.stable"), false);
});

test("documentation ranges use the shared grammar", () => {
  assert.deepEqual(parseDocumentationRange("Godot 4.3–4.6"), { min: "4.3", max: "4.6" });
  assert.deepEqual(parseDocumentationRange("Godot 4.3.stable - Godot 4.6.stable"), { min: "4.3", max: "4.6" });
  assert.equal(parseDocumentationRange("Godot 4–6"), null);
});
