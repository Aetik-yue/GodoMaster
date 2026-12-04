import { createHash } from "node:crypto";
import { readFile, readdir, realpath } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface SourceFingerprintOptions {
  templateUrl?: URL | undefined;
  aliasesUrl?: URL | undefined;
}

export interface SourceFingerprint {
  fingerprint: string;
  fileCount: number;
}

const DEFAULT_TEMPLATE_URL = new URL("../../data/templates.json", import.meta.url);
const DEFAULT_ALIASES_URL = new URL("../../data/search-aliases.json", import.meta.url);

async function readOptionalFile(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch {
    return null;
  }
}

export async function fingerprintSkillSources(
  skillRoot: string,
  options: SourceFingerprintOptions = {},
): Promise<SourceFingerprint> {
  const root = await realpath(skillRoot);
  const files: Array<{ path: string; content: Buffer | null }> = [];
  const add = async (path: string) => {
    files.push({ path, content: await readOptionalFile(path) });
  };

  await add(resolve(root, "SKILL.md"));
  await add(resolve(root, "lifecycle.json"));
  await add(resolve(root, "skill.json"));
  await add(resolve(root, "CHANGELOG.md"));
  await add(resolve(root, ".claude-plugin", "plugin.json"));

  const referencesDirectory = resolve(root, "references");
  let referenceNames: string[] = [];
  try {
    const entries = await readdir(referencesDirectory, { withFileTypes: true });
    referenceNames = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
      .map((entry) => entry.name)
      .sort((left, right) => left.localeCompare(right));
  } catch {
    // buildIndex reports the missing references directory with an actionable error.
  }
  for (const name of referenceNames) await add(resolve(referencesDirectory, name));

  const skillsDirectory = resolve(root, "..");
  const claudeDirectory = resolve(skillsDirectory, "..");
  if (basename(skillsDirectory) === "skills" && basename(claudeDirectory) === ".claude") {
    const repositoryRoot = resolve(claudeDirectory, "..");
    await add(resolve(repositoryRoot, "skill.json"));
    await add(resolve(repositoryRoot, "CHANGELOG.md"));
    await add(resolve(repositoryRoot, ".claude-plugin", "plugin.json"));
  }

  await add(fileURLToPath(options.templateUrl ?? DEFAULT_TEMPLATE_URL));
  await add(fileURLToPath(options.aliasesUrl ?? DEFAULT_ALIASES_URL));

  const digest = createHash("sha256");
  let present = 0;
  for (const file of files.sort((left, right) => left.path.localeCompare(right.path))) {
    digest.update(`${file.path}\0`);
    if (file.content) {
      present += 1;
      digest.update(`file\0${file.content.length}\0`);
      digest.update(file.content);
    } else {
      digest.update("missing\0");
    }
    digest.update("\0");
  }
  return { fingerprint: digest.digest("hex"), fileCount: present };
}
