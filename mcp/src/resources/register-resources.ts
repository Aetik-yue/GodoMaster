import { createHash } from "node:crypto";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { getReference } from "../index/get-reference.js";
import { getVersionInfo } from "../index/versions.js";
import { catalog } from "../tools/catalog.js";
import type { IndexStore } from "../index-store.js";
import type { ReferenceResourceOutput, SkillIndex } from "../types.js";

function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

function jsonResource(uri: URL, data: unknown) {
  return {
    contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(data, null, 2) }],
  };
}

function withSchemaVersion(data: unknown): Record<string, unknown> {
  return { ...(data as Record<string, unknown>), schemaVersion: 1 };
}

function referenceOrThrow(index: SkillIndex, id: string) {
  const reference = index.references.find((item) => item.id === id);
  if (!reference) throw new Error(`Unknown reference: ${id}`);
  return reference;
}

export function readReferenceResource(
  index: SkillIndex,
  id: string,
  part: "full" | "section",
  sectionId?: string,
): ReferenceResourceOutput {
  const reference = referenceOrThrow(index, id);
  let content: string;
  let lineStart: number;
  let lineEnd: number;
  let resolvedSectionId: string | null = null;

  if (part === "full") {
    content = reference.content;
    lineStart = 1;
    lineEnd = reference.lineCount;
  } else {
    if (!sectionId) throw new Error("sectionId is required for a section resource.");
    const section = reference.sections.find((candidate) => candidate.id === sectionId);
    if (!section) throw new Error(`Unknown section ${sectionId} in ${reference.id}.`);
    const lines = reference.content.split(/\r?\n/);
    content = lines.slice(section.lineStart - 1, section.lineEnd).join("\n");
    lineStart = section.lineStart;
    lineEnd = section.lineEnd;
    resolvedSectionId = section.id;
  }

  return {
    referenceId: reference.id,
    sectionId: resolvedSectionId,
    part,
    title: reference.title,
    path: reference.path,
    lineStart,
    lineEnd,
    content,
    truncated: false,
    sourceContentHash: reference.contentHash,
    contentHash: sha256(content),
  };
}

export function registerResources(server: McpServer, indexStore: IndexStore): void {
  server.registerResource(
    "GodoMaster Lifecycle",
    "godomaster://lifecycle",
    { title: "GodoMaster Lifecycle", mimeType: "application/json", description: "Lifecycle stages, reference bundles, and entry/exit evidence." },
    async (uri) => jsonResource(uri, withSchemaVersion({ stages: indexStore.get().lifecycle })),
  );

  server.registerResource(
    "GodoMaster Catalog",
    "godomaster://catalog",
    { title: "GodoMaster Catalog", mimeType: "application/json", description: "Reference and capability catalog." },
    async (uri) => jsonResource(uri, withSchemaVersion(catalog(indexStore.get(), {}, (await indexStore.status()).stale))),
  );

  server.registerResource(
    "GodoMaster Version",
    "godomaster://version",
    { title: "GodoMaster Version", mimeType: "application/json", description: "Release and validation evidence." },
    async (uri) => jsonResource(uri, withSchemaVersion(getVersionInfo(indexStore.get()))),
  );

  server.registerResource(
    "GodoMaster Version Gates",
    "godomaster://version-gates",
    { title: "GodoMaster Version Gates", mimeType: "application/json", description: "Godot version compatibility gates." },
    async (uri) => jsonResource(uri, withSchemaVersion({ capabilities: indexStore.get().capabilities })),
  );

  const overviewTemplate = new ResourceTemplate("godomaster://reference/{id}", {
    list: async () => ({
      resources: indexStore.get().references.map((reference) => ({
        uri: `godomaster://reference/${reference.id}`,
        name: reference.title,
        description: reference.description,
        mimeType: "text/markdown",
      })),
    }),
  });
  server.registerResource(
    "GodoMaster Reference Overview",
    overviewTemplate,
    { title: "GodoMaster Reference Overview", mimeType: "text/markdown", description: "Canonical reference overview." },
    async (uri, variables) => {
      const id = String(variables.id ?? "");
      const data = getReference(indexStore.get(), { referenceId: id, part: "overview" });
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: data.content }] };
    },
  );

  const fullTemplate = new ResourceTemplate("godomaster://reference/{id}/full", {
    list: async () => ({
      resources: indexStore.get().references.map((reference) => ({
        uri: `godomaster://reference/${reference.id}/full`,
        name: `${reference.title} Full Text`,
        description: `Complete canonical document (${reference.lineCount} lines).`,
        mimeType: "application/json",
      })),
    }),
  });
  server.registerResource(
    "GodoMaster Reference Full Text",
    fullTemplate,
    { title: "GodoMaster Reference Full Text", mimeType: "application/json", description: "Complete, untruncated canonical reference." },
    async (uri, variables) => {
      const id = String(variables.id ?? "");
      return jsonResource(uri, withSchemaVersion(readReferenceResource(indexStore.get(), id, "full")));
    },
  );

  const sectionTemplate = new ResourceTemplate("godomaster://reference/{id}/section/{sectionId}", {
    list: undefined,
  });
  server.registerResource(
    "GodoMaster Reference Section",
    sectionTemplate,
    { title: "GodoMaster Reference Section", mimeType: "application/json", description: "Canonical reference section with source line range and hashes." },
    async (uri, variables) => {
      const id = String(variables.id ?? "");
      const sectionId = String(variables.sectionId ?? "");
      return jsonResource(uri, withSchemaVersion(readReferenceResource(indexStore.get(), id, "section", sectionId)));
    },
  );

  const checklistTemplate = new ResourceTemplate("godomaster://checklists/{id}", {
    list: async () => ({
      resources: indexStore.get().references.map((reference) => ({
        uri: `godomaster://checklists/${reference.id}`,
        name: `${reference.title} Checklist`,
        description: `${reference.checklist.length} acceptance items.`,
        mimeType: "application/json",
      })),
    }),
  });
  server.registerResource(
    "GodoMaster Checklist",
    checklistTemplate,
    { title: "GodoMaster Checklist", mimeType: "application/json", description: "Canonical acceptance checklist." },
    async (uri, variables) => {
      const id = String(variables.id ?? "");
      const reference = referenceOrThrow(indexStore.get(), id);
      return jsonResource(uri, withSchemaVersion({
        referenceId: reference.id,
        sourceContentHash: reference.contentHash,
        items: reference.checklist,
      }));
    },
  );
}
