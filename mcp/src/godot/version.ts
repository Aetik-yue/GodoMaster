export interface GodotVersion {
  major: number;
  minor: number;
  patch: number;
}

export interface ParsedGodotVersion extends GodotVersion {
  normalized: string;
  prerelease: boolean;
  prereleaseChannel: "dev" | "alpha" | "beta" | "rc" | null;
  prereleaseNumber: number;
}

const STABLE_SUFFIXES = new Set([
  "",
  "stable",
  "mono",
  "official",
  "stable.mono",
  "stable.official",
  "stable.official.hash",
  "stable.steam",
  "stable.steam.hash",
]);

const PRERELEASE_CHANNELS = new Set(["dev", "alpha", "beta", "rc"]);

/** Parse the version grammar shared by detection, version gates, and static audit. */
export function parseGodotVersion(input: string): ParsedGodotVersion | null {
  const raw = input.trim().replace(/^\uFEFF/, "");
  const match = /^(?:godot\s+)?v?(\d+)\.(\d+)(?:\.(\d+))?(?:[.-](.+))?$/i.exec(raw);
  if (!match?.[1] || !match[2]) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3] ?? 0);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }

  const suffix = (match[4] ?? "").toLowerCase();
  const numeric = `${major}.${minor}${match[3] ? `.${patch}` : ""}`;
  if (STABLE_SUFFIXES.has(suffix) || /^(?:stable\.)?(?:official|steam)\.[0-9a-f]{8,64}$/.test(suffix)) {
    return {
      major,
      minor,
      patch,
      normalized: numeric,
      prerelease: false,
      prereleaseChannel: null,
      prereleaseNumber: 0,
    };
  }

  const prerelease = /^(dev|alpha|beta|rc)(\d*)$/.exec(suffix);
  if (!prerelease?.[1] || !PRERELEASE_CHANNELS.has(prerelease[1])) return null;
  const prereleaseNumber = Number(prerelease[2] || 0);
  if (!Number.isSafeInteger(prereleaseNumber)) return null;
  return {
    major,
    minor,
    patch,
    normalized: `${numeric}.${prerelease[1]}${prerelease[2] ?? ""}`,
    prerelease: true,
    prereleaseChannel: prerelease[1] as ParsedGodotVersion["prereleaseChannel"],
    prereleaseNumber,
  };
}

export function normalizeGodotVersion(input: string): string | null {
  return parseGodotVersion(input)?.normalized ?? null;
}

export function isGodotVersionPrerelease(version: string): boolean {
  return parseGodotVersion(version)?.prerelease ?? false;
}

export function compareGodotVersions(left: string, right: string): number | null {
  const a = parseGodotVersion(left);
  const b = parseGodotVersion(right);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  if (!a.prerelease && !b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;

  const order: Record<NonNullable<ParsedGodotVersion["prereleaseChannel"]>, number> = {
    dev: 0,
    alpha: 1,
    beta: 2,
    rc: 3,
  };
  const aRank = order[a.prereleaseChannel ?? "dev"];
  const bRank = order[b.prereleaseChannel ?? "dev"];
  if (aRank !== bRank) return aRank < bRank ? -1 : 1;
  if (a.prereleaseNumber === b.prereleaseNumber) return 0;
  return a.prereleaseNumber < b.prereleaseNumber ? -1 : 1;
}

export function versionSupports(engineVersion: string, minimumVersion: string): boolean | null {
  const engine = parseGodotVersion(engineVersion);
  const minimum = parseGodotVersion(minimumVersion);
  if (!engine || !minimum) return null;
  if (engine.prerelease && !minimum.prerelease) return false;
  return (compareGodotVersions(engineVersion, minimumVersion) ?? -1) >= 0;
}

export function parseDocumentationRange(text: string): { min: string; max: string } | null {
  const pattern = /Godot\s+(\d+\.\d+(?:\.\d+)?(?:\.(?:stable|mono|official))?)\s*[–—-]\s*(?:Godot\s+)?(\d+\.\d+(?:\.\d+)?(?:\.(?:stable|mono|official))?)/i;
  const match = pattern.exec(text);
  if (!match?.[1] || !match[2]) return null;
  const min = normalizeGodotVersion(match[1]);
  const max = normalizeGodotVersion(match[2]);
  return min && max ? { min, max } : null;
}
