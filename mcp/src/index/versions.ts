import type {
  Capability,
  ReleaseInfo,
  SkillIndex,
  ValidationEvidence,
} from "../types.js";
import {
  compareGodotVersions,
  isGodotVersionPrerelease,
  normalizeGodotVersion,
  parseDocumentationRange,
  parseGodotVersion,
  versionSupports,
} from "../godot/version.js";

export {
  compareGodotVersions,
  isGodotVersionPrerelease,
  normalizeGodotVersion,
  parseDocumentationRange,
  parseGodotVersion,
  versionSupports,
} from "../godot/version.js";
export type { GodotVersion, ParsedGodotVersion } from "../godot/version.js";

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

function compareGodotSeries(left: string, right: string): number | null {
  const a = parseGodotVersion(left);
  const b = parseGodotVersion(right);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  return 0;
}

export function getVersionInfo(index: SkillIndex, input: VersionInfoInput = {}): VersionInfoOutput {
  const requestedEngineVersion = input.engineVersion
    ? normalizeGodotVersion(input.engineVersion)
    : null;
  const range = index.release.documentationRange;
  const rangeComparison = requestedEngineVersion
    ? compareGodotSeries(requestedEngineVersion, range.min)
    : null;
  const upperComparison = requestedEngineVersion
    ? compareGodotSeries(requestedEngineVersion, range.max)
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
  if (requestedEngineVersion && isGodotVersionPrerelease(requestedEngineVersion)) {
    warnings.push(
      `Godot ${requestedEngineVersion} is a prerelease and does not satisfy stable-engine minimum requirements.`,
    );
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
