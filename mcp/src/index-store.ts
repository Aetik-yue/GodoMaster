import { buildIndex, type BuildIndexOptions } from "./index/build-index.js";
import { fingerprintSkillSources, type SourceFingerprint } from "./index/source-fingerprint.js";
import type { SkillIndex } from "./types.js";

export interface IndexStatus {
  releaseVersion: string;
  indexHash: string;
  builtAt: string;
  sourceFileCount: number;
  sourceFingerprint: string;
  referenceCount: number;
  templateCount: number;
  stale: boolean;
}

interface IndexStoreOptions extends BuildIndexOptions {
  skillRoot: string;
}

interface VerifiedSnapshot {
  index: SkillIndex;
  source: SourceFingerprint;
}

export async function buildVerifiedSnapshot(
  build: () => Promise<SkillIndex>,
  fingerprint: () => Promise<SourceFingerprint>,
  attempts = 3,
): Promise<VerifiedSnapshot> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const before = await fingerprint();
    const index = await build();
    const after = await fingerprint();
    if (before.fingerprint === after.fingerprint) return { index, source: after };
  }
  throw new Error("Canonical sources changed repeatedly while the index was being built; retry the refresh.");
}

export class IndexStore {
  private constructor(
    private readonly skillRoot: string,
    private readonly options: BuildIndexOptions,
    private index: SkillIndex,
    private currentFingerprint: string,
    private currentFileCount: number,
  ) {}

  static async create(options: IndexStoreOptions): Promise<IndexStore> {
    const resolvedOptions: BuildIndexOptions = {
      templateUrl: options.templateUrl ?? new URL("../data/templates.json", import.meta.url),
      aliasesUrl: options.aliasesUrl ?? new URL("../data/search-aliases.json", import.meta.url),
      requireLifecycle: true,
    };
    const snapshot = await buildVerifiedSnapshot(
      () => buildIndex(options.skillRoot, resolvedOptions),
      () => fingerprintSkillSources(options.skillRoot, resolvedOptions),
    );
    return new IndexStore(
      options.skillRoot,
      resolvedOptions,
      snapshot.index,
      snapshot.source.fingerprint,
      snapshot.source.fileCount,
    );
  }

  get(): SkillIndex {
    return this.index;
  }

  private async statusFor(stale: boolean): Promise<IndexStatus> {
    return {
      releaseVersion: this.index.release.version,
      indexHash: this.index.stats.indexHash,
      builtAt: this.index.freshness.builtAt,
      sourceFileCount: this.currentFileCount,
      sourceFingerprint: this.currentFingerprint,
      referenceCount: this.index.references.length,
      templateCount: this.index.templates.length,
      stale,
    };
  }

  async status(): Promise<IndexStatus> {
    const current = await fingerprintSkillSources(this.skillRoot, this.options);
    return this.statusFor(current.fingerprint !== this.currentFingerprint);
  }

  async refresh(): Promise<IndexStatus> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.refreshInternal();
    try {
      return await this.refreshing;
    } finally {
      this.refreshing = null;
    }
  }

  private refreshing: Promise<IndexStatus> | null = null;

  private async refreshInternal(): Promise<IndexStatus> {
    const snapshot = await buildVerifiedSnapshot(
      () => buildIndex(this.skillRoot, this.options),
      () => fingerprintSkillSources(this.skillRoot, this.options),
    );
    this.index = snapshot.index;
    this.currentFingerprint = snapshot.source.fingerprint;
    this.currentFileCount = snapshot.source.fileCount;
    return this.statusFor(false);
  }
}
