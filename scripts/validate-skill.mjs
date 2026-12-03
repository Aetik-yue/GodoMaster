#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillDir = join(root, ".claude", "skills", "godomaster");
const referencesDir = join(skillDir, "references");
const errors = [];
const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

function fail(message) {
  errors.push(message);
}

function readJson(relativePath) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    fail(`Missing JSON file: ${relativePath}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(`Invalid JSON in ${relativePath}: ${error.message}`);
    return null;
  }
}

function readText(relativePath) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) {
    fail(`Missing file: ${relativePath}`);
    return "";
  }
  return readFileSync(absolutePath, "utf8");
}

function listMarkdownFiles(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".md"))
    .sort();
}

const skillPath = ".claude/skills/godomaster/SKILL.md";
const skill = readText(skillPath);
const skillLines = skill.trimEnd().split(/\r?\n/).length;
if (skillLines >= 200) {
  fail(`SKILL.md must stay under 200 lines; found ${skillLines}`);
}

const routeMatches = [...skill.matchAll(/`(references\/[^`]+\.md)`/g)];
const routes = routeMatches.map((match) => match[1]);
if (routes.length === 0) fail("SKILL.md does not route to any references");
if (new Set(routes).size !== routes.length) fail("SKILL.md contains duplicate reference routes");

const routedFiles = new Set(routes.map((route) => route.replace(/^references\//, "")));
const referenceFiles = listMarkdownFiles(referencesDir);
const physicalFiles = new Set(referenceFiles);
if (referenceFiles.length !== 22) {
  fail(`Expected 22 references (00–21); found ${referenceFiles.length}`);
}
for (const file of routedFiles) {
  if (!physicalFiles.has(file)) fail(`Routed reference is missing: references/${file}`);
}
for (const file of physicalFiles) {
  if (!routedFiles.has(file)) fail(`Reference is not routed from SKILL.md: references/${file}`);
}

const requiredRelated = new Set([
  "00-workflow-and-versioning.md",
  "01-godot-project-setup.md",
  "07-godot-physics.md",
  "09-godot-ui-design.md",
  "14-godot-file-io.md",
  "15-godot-shaders.md",
  "16-godot-networking.md",
  "17-godot-testing.md",
  "19-godot-localization.md",
  "20-godot-ai-behavior.md",
]);

for (const file of referenceFiles) {
  const relativePath = `.claude/skills/godomaster/references/${file}`;
  const content = readText(relativePath);
  const checklistMatch = /^## Verification Checklist\s*$/m.exec(content);
  const checklistIndex = checklistMatch?.index ?? -1;
  if (checklistIndex === -1) {
    fail(`${relativePath} is missing ## Verification Checklist`);
    continue;
  }
  if (requiredRelated.has(file)) {
    const relatedMatch = /^## Related References\s*$/m.exec(content);
    const relatedIndex = relatedMatch?.index ?? -1;
    if (relatedIndex === -1 || relatedIndex > checklistIndex) {
      fail(`${relativePath} must place ## Related References before its checklist`);
    }
  }
}

const markdownFiles = [
  "README.md",
  "README.en.md",
  ...(existsSync(join(root, "README.en-US.md")) ? ["README.en-US.md"] : []),
  "MIGRATION.md",
  "RELEASE_CHECKLIST.md",
  "CHANGELOG.md",
  "mcp/README.md",
  skillPath,
  ...referenceFiles.map((file) => `.claude/skills/godomaster/references/${file}`),
];

for (const relativePath of markdownFiles) {
  const absolutePath = join(root, relativePath);
  if (!existsSync(absolutePath)) continue;
  const content = readFileSync(absolutePath, "utf8");
  for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].trim();
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue;
    const pathOnly = target.split("#")[0];
    if (!pathOnly) continue;
    const resolved = resolve(dirname(absolutePath), pathOnly);
    if (!existsSync(resolved)) {
      fail(`${relativePath} has a broken relative link: ${target}`);
    }
  }
}

const pngPath = join(root, "icon.png");
const svgPath = join(root, "icon.svg");
if (!existsSync(pngPath)) {
  fail("Missing logo asset: icon.png");
} else {
  const png = readFileSync(pngPath);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (png.length < 26 || !png.subarray(0, 8).equals(signature)) {
    fail("icon.png is not a valid PNG file");
  } else {
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    const colorType = png[25];
    if (width !== 512 || height !== 512) {
      fail(`icon.png must be 512×512; found ${width}×${height}`);
    }
    if (colorType !== 6) {
      fail("icon.png must use RGBA color type for transparency");
    }
  }
}
if (!existsSync(svgPath)) {
  fail("Missing logo source: icon.svg");
} else {
  const svg = readFileSync(svgPath, "utf8");
  if (!/<svg\b/i.test(svg)) fail("icon.svg does not contain an SVG root element");
  if (/<text\b/i.test(svg)) fail("icon.svg must not depend on system fonts for its wordmark");
}
for (const readme of ["README.md", "README.en.md"]) {
  const content = readText(readme);
  if (!/<img\s+src=["']icon\.png["']/i.test(content)) {
    fail(`${readme} must display the relative icon.png asset`);
  }
}

const skillMetadata = readJson("skill.json");
const plugin = readJson(".claude-plugin/plugin.json");
const marketplace = readJson(".claude-plugin/marketplace.json");
const mcpPackage = readJson("mcp/package.json");
const mcpLockfile = readJson("mcp/package-lock.json");
const version = skillMetadata?.version;
if (!version) {
  fail("skill.json must declare the canonical version");
} else if (!semverPattern.test(version)) {
  fail(`skill.json version must be valid SemVer; found ${version}`);
}
if (plugin && plugin.version !== version) {
  fail(`Plugin version ${plugin.version} does not match skill.json version ${version}`);
}
if (marketplace?.metadata?.version !== version) {
  fail(`Marketplace metadata version does not match skill.json version ${version}`);
}
for (const entry of marketplace?.plugins ?? []) {
  if (entry.version !== version) {
    fail(`Marketplace plugin ${entry.name} version does not match skill.json version ${version}`);
  }
}
if (mcpPackage && mcpPackage.version !== version) {
  fail(`MCP package version ${mcpPackage.version} does not match skill.json version ${version}`);
}
if (mcpLockfile && mcpLockfile.version !== version) {
  fail(`MCP lockfile root version ${mcpLockfile.version} does not match skill.json version ${version}`);
}
if (mcpLockfile && mcpLockfile.packages?.[""]?.version !== version) {
  fail(`MCP lockfile packages[\"\"].version does not match skill.json version ${version}`);
}

const expectedTag = `v${version}`;
for (const readme of ["README.md", "README.en.md"]) {
  const content = readText(readme);
  const pinnedTags = new Set();
  for (const match of content.matchAll(/https:\/\/raw\.githubusercontent\.com\/[^/\s]+\/[^/\s]+\/(v[0-9][^/\s]*)\/install\.sh/g)) {
    pinnedTags.add(match[1]);
  }
  for (const match of content.matchAll(/--ref\s+(v[0-9][^\s`]+)/g)) {
    pinnedTags.add(match[1]);
  }
  if (pinnedTags.size === 0) {
    fail(`${readme} must include a pinned release tag example`);
  }
  for (const tag of pinnedTags) {
    if (tag !== expectedTag) {
      fail(`${readme} pinned tag ${tag} does not match skill.json tag ${expectedTag}`);
    }
  }
}

const changelog = readText("CHANGELOG.md");
const releaseHeadings = [...changelog.matchAll(/^## \[([^\]]+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/gm)];
const datedReleases = releaseHeadings.filter((match) => match[2]);
const currentRelease = datedReleases[0];
if (!currentRelease || currentRelease[1] !== version || !currentRelease[2]) {
  fail(`CHANGELOG.md must have a current dated release heading for ${version}`);
}
if (releaseHeadings.filter((match) => match[1] === version).length > 1) {
  fail(`CHANGELOG.md must not contain duplicate headings for release ${version}`);
}

for (const skillPath of plugin?.skills ?? []) {
  const resolved = resolve(root, skillPath);
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    fail(`Plugin skills path is missing: ${skillPath}`);
  } else if (!existsSync(join(resolved, "SKILL.md"))) {
    fail(`Plugin skills path has no SKILL.md: ${skillPath}`);
  }
}

const activeFiles = [
  "README.md",
  "README.en.md",
  ...(existsSync(join(root, "README.en-US.md")) ? ["README.en-US.md"] : []),
  "CLAUDE.md",
  "skill.json",
  ".claude-plugin/plugin.json",
  ".claude-plugin/marketplace.json",
  skillPath,
  ...referenceFiles.map((file) => `.claude/skills/godomaster/references/${file}`),
];
const forbiddenPatterns = [
  /npm\s+install\s+-g\s+godomaster-skill/i,
  /npx\s+godomaster-skill/i,
  /npm\s+run\s+sync/i,
  /cli[\\/]+assets/i,
  /scripts[\\/]+sync-assets\.js/i,
];
for (const relativePath of activeFiles) {
  if (!existsSync(join(root, relativePath))) continue;
  const content = readFileSync(join(root, relativePath), "utf8");
  for (const pattern of forbiddenPatterns) {
    if (pattern.test(content)) fail(`${relativePath} still contains removed npm distribution syntax`);
  }
}

for (const removedPath of ["cli", "package.json", "scripts/sync-assets.js"]) {
  if (existsSync(join(root, removedPath))) fail(`Removed npm distribution path still exists: ${removedPath}`);
}

if (errors.length > 0) {
  console.error("Skill validation failed:\n");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Skill validation passed: ${referenceFiles.length} references, ${skillLines} SKILL.md lines, version ${version}.`);
