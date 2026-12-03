import type {
  Capability,
  ReleaseInfo,
  SkillIndex,
  ValidationEvidence,
} from "../types.js";

export interface GodotVersion {
  major: number;
  minor: number;
  patch: number;
}

export interface DocumentationRangeAssessment {
  min: string;
  max: string;
  source: string;
  requestedWithinRange: boolean | null;
}

export interface CapabilityAssessment extends Capability {
  supported: boolean | null;
  status: "supported" | "below_minimum" | "version_sensitive" | "unknown";
  message: string;
}

export interface VersionInfoInput {
  engineVersion?: string | undefined;
  capability?: string | undefined;
}

export interface VersionInfoOutput {
  release: ReleaseInfo;
  requestedEngineVersion: string | null;
  documentationRange: DocumentationRangeAssessment;
  capabilities: CapabilityAssessment[];
  validationEvidence: ValidationEvidence[];
  requestedVersionEvidence: ValidationEvidence[];
  validationSummary: {
    reportedEngineVersions: string[];
    verifiedEngineVersions: string[];
    note: string;
  };
  limitations: string[];
  warnings: string[];
}

export function normalizeGodotVersion(input: string): string | null {
  const match = /^(?:godot\s*)?v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[.-](?:stable|mono|official))?$/i.exec(
    input.trim(),
  );
  if (!match) return null;
  const major = match[1];
  const minor = match[2];
  const patch = match[3];
  if (!major) return null;
  return minor ? `${major}.${minor}${patch ? `.${patch}` : ""}` : major;
}

export function parseGodotVersion(input: string): GodotVersion | null {
  const normalized = normalizeGodotVersion(input);
  if (!normalized) return null;
  const parts = normalized.split(".").map(Number);
  return {
    major: parts[0] ?? 0,
    minor: parts[1] ?? 0,
    patch: parts[2] ?? 0,
  };
}

export function compareGodotVersions(left: string, right: string): number | null {
  const a = parseGodotVersion(left);
  const b = parseGodotVersion(right);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  return 0;
}

export function versionSupports(engineVersion: string, minimumVersion: string): boolean | null {
  const comparison = compareGodotVersions(engineVersion, minimumVersion);
  return comparison === null ? null : comparison >= 0;
}

export function parseDocumentationRange(text: string): { min: string; max: string } | null {
  const pattern = /Godot\s+(\d+(?:\.\d+){0,2}(?:\.(?:stable|mono|official))?)\s*[–—-]\s*(?:Godot\s+)?(\d+(?:\.\d+){0,2}(?:\.(?:stable|mono|official))?)/i;
  const match = pattern.exec(text);
  if (!match?.[1] || !match[2]) return null;
  const min = normalizeGodotVersion(match[1]);
  const max = normalizeGodotVersion(match[2]);
  return min && max ? { min, max } : null;
}

function cloneRelease(release: ReleaseInfo): ReleaseInfo {
  return {
    name: release.name,
    version: release.version,
    source: release.source,
    documentationRange: { ...release.documentationRange },
    validationEvidence: release.validationEvidence.map((item) => ({ ...item })),
    limitations: [...release.limitations],
  };
}

function assessCapability(capability: Capability, engineVersion: string | null): CapabilityAssessment {
  if (!capability.minimumVersion) {
    return {
      ...capability,
      supported: null,
      status: "version_sensitive",
      message: `Minimum is documented as “${capability.rawMinimum}”; inspect the target engine and apply the documented fallback.`,
    };
  }
  if (!engineVersion) {
    return {
      ...capability,
      supported: null,
      status: "unknown",
      message: `Provide an engine version to check the ${capability.minimumVersion} minimum.`,
    };
  }
  const supported = versionSupports(engineVersion, capability.minimumVersion);
  if (supported === null) {
    return {
      ...capability,
      supported: null,
      status: "unknown",
      message: `Could not compare “${engineVersion}” with ${capability.minimumVersion}.`,
    };
  }
  return {
    ...capability,
    supported,
    status: supported ? "supported" : "below_minimum",
    message: supported
      ? `${engineVersion} meets the documented ${capability.minimumVersion} minimum.`
      : `${engineVersion} is below ${capability.minimumVersion}. ${capability.fallback}`,
  };
}

export function getVersionInfo(index: SkillIndex, input: VersionInfoInput = {}): VersionInfoOutput {
  const requestedEngineVersion = input.engineVersion
    ? normalizeGodotVersion(input.engineVersion)
    : null;
  const range = index.release.documentationRange;
  const rangeComparison = requestedEngineVersion
    ? compareGodotVersions(requestedEngineVersion, range.min)
    : null;
  const upperComparison = requestedEngineVersion
    ? compareGodotVersions(requestedEngineVersion, range.max)
    : null;
  const requestedWithinRange =
    rangeComparison === null || upperComparison === null
      ? null
      : rangeComparison >= 0 && upperComparison <= 0;

  const capabilityQuery = input.capability?.trim().toLowerCase();
  const capabilities = index.capabilities
    .filter((capability) => {
      if (!capabilityQuery) return true;
      return (
        capability.id.toLowerCase().includes(capabilityQuery) ||
        capability.label.toLowerCase().includes(capabilityQuery) ||
        capability.rawMinimum.toLowerCase().includes(capabilityQuery)
      );
    })
    .map((capability) => assessCapability(capability, requestedEngineVersion));

  const warnings: string[] = [];
  if (input.engineVersion && !requestedEngineVersion) {
    warnings.push(`Could not normalize Godot version “${input.engineVersion}”.`);
  }
  if (input.capability && capabilities.length === 0) {
    warnings.push(`No capability matched “${input.capability}”.`);
  }
  if (requestedEngineVersion && requestedWithinRange === false) {
    warnings.push(
      `Godot ${requestedEngineVersion} is outside the documented ${range.min}–${range.max} range; documentation coverage does not imply validation.`,
    );
  }

  const requestedVersionEvidence = requestedEngineVersion
    ? index.release.validationEvidence.filter(
        (evidence) => normalizeGodotVersion(evidence.engineVersion) === requestedEngineVersion,
      )
    : [];
  const reportedEngineVersions = [
    ...new Set(
      index.release.validationEvidence
        .map((evidence) => normalizeGodotVersion(evidence.engineVersion))
        .filter((version): version is string => version !== null),
    ),
  ].sort((a, b) => (compareGodotVersions(a, b) ?? 0));
  const verifiedEngineVersions = [
    ...new Set(
      index.release.validationEvidence
        .filter((evidence) => evidence.status === "verified")
        .map((evidence) => normalizeGodotVersion(evidence.engineVersion))
        .filter((version): version is string => version !== null),
    ),
  ].sort((a, b) => (compareGodotVersions(a, b) ?? 0));

  return {
    release: cloneRelease(index.release),
    requestedEngineVersion,
    documentationRange: { ...range, requestedWithinRange },
    capabilities,
    validationEvidence: index.release.validationEvidence.map((evidence) => ({ ...evidence })),
    requestedVersionEvidence: requestedVersionEvidence.map((evidence) => ({ ...evidence })),
    validationSummary: {
      reportedEngineVersions,
      verifiedEngineVersions,
      note: "Documentation range is coverage metadata. Only explicit evidence entries report engine validation, and reported evidence is not independently re-verified by this index.",
    },
    limitations: [...index.release.limitations],
    warnings,
  };
}
