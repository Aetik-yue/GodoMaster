import { GodoMasterError } from "../errors.js";
import type { EditorBridgeClient } from "./editor-bridge.js";

export interface EditorStatusResult {
  connected: boolean;
  protocol: number | null;
  editorVersion: string | null;
  projectPath: string | null;
  editedScenePath: string | null;
  selectedNodePaths: string[];
  playing: boolean;
  error: { code: string; message: string } | null;
}

function assertEnabled(enabled: boolean): void {
  if (!enabled) {
    throw new GodoMasterError("Editor bridge is disabled. Set GODOMASTER_ENABLE_EDITOR_BRIDGE=1.", {
      code: "EDITOR_BRIDGE_DISABLED",
    });
  }
}

function bridgeError(error: unknown): { code: string; message: string } {
  if (error instanceof GodoMasterError) {
    const editorCode = typeof error.details?.editorCode === "string" ? error.details.editorCode : error.code;
    return { code: editorCode, message: error.message };
  }
  return { code: "EDITOR_BRIDGE_ERROR", message: error instanceof Error ? error.message : String(error) };
}

export async function editorStatus(
  client: EditorBridgeClient,
  enabled: boolean,
): Promise<EditorStatusResult> {
  assertEnabled(enabled);
  try {
    const result = await client.request<Omit<EditorStatusResult, "connected" | "error">>("status");
    return {
      connected: true,
      protocol: result.protocol,
      editorVersion: result.editorVersion,
      projectPath: result.projectPath,
      editedScenePath: result.editedScenePath,
      selectedNodePaths: result.selectedNodePaths,
      playing: result.playing,
      error: null,
    };
  } catch (error) {
    return {
      connected: false,
      protocol: null,
      editorVersion: null,
      projectPath: null,
      editedScenePath: null,
      selectedNodePaths: [],
      playing: false,
      error: bridgeError(error),
    };
  }
}

export async function editorSceneTree(
  client: EditorBridgeClient,
  enabled: boolean,
  input: { maxDepth?: number | undefined; maxNodes?: number | undefined },
): Promise<Record<string, unknown>> {
  assertEnabled(enabled);
  return client.request<Record<string, unknown>>("scene_tree", {
    maxDepth: input.maxDepth,
    maxNodes: input.maxNodes,
  });
}

export async function editorInspectNode(
  client: EditorBridgeClient,
  enabled: boolean,
  input: { nodePath: string; includeProperties?: boolean | undefined },
): Promise<Record<string, unknown>> {
  assertEnabled(enabled);
  return client.request<Record<string, unknown>>("inspect_node", {
    nodePath: input.nodePath,
    includeProperties: input.includeProperties ?? true,
  });
}

export type EditorEditOperation =
  | { operation: "create"; parentPath?: string | undefined; type: string; name?: string | undefined; properties?: Record<string, unknown> | undefined }
  | { operation: "set_property"; nodePath: string; property: string; value: unknown }
  | { operation: "delete"; nodePath: string }
  | { operation: "rename"; nodePath: string; name: string }
  | { operation: "reparent"; nodePath: string; newParentPath: string }
  | { operation: "duplicate"; nodePath: string; name?: string | undefined };

export async function editorEditNode(
  client: EditorBridgeClient,
  enabled: boolean,
  operation: EditorEditOperation,
): Promise<Record<string, unknown>> {
  assertEnabled(enabled);
  return client.request<Record<string, unknown>>("edit_node", operation as unknown as Record<string, unknown>);
}

export type EditorUiOperation =
  | { operation: "open_scene"; scenePath: string }
  | { operation: "select_node"; nodePath: string }
  | { operation: "save_scene" }
  | { operation: "play_scene" }
  | { operation: "stop_scene" };

export async function editorUi(
  client: EditorBridgeClient,
  enabled: boolean,
  operation: EditorUiOperation,
): Promise<Record<string, unknown>> {
  assertEnabled(enabled);
  const result = await client.request<Record<string, unknown>>("ui", operation as unknown as Record<string, unknown>);
  return { ...result, warnings: [] };
}
