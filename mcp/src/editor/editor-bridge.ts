import { createConnection } from "node:net";
import { randomUUID } from "node:crypto";
import { GodoMasterError } from "../errors.js";

export interface EditorBridgeConfig {
  host: string;
  port: number;
  token: string | null;
  timeoutMs?: number | undefined;
}

interface EditorBridgeResponse {
  id?: unknown;
  ok?: unknown;
  result?: unknown;
  error?: { code?: unknown; message?: unknown } | undefined;
}

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export class EditorBridgeClient {
  private readonly timeoutMs: number;

  constructor(private readonly config: EditorBridgeConfig) {
    this.timeoutMs = Math.max(500, Math.min(30_000, config.timeoutMs ?? 5_000));
  }

  async request<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = randomUUID();
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      let buffer = "";
      let bytes = 0;
      const socket = createConnection({ host: this.config.host, port: this.config.port });
      const fail = (error: GodoMasterError): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        reject(error);
      };
      const timer = setTimeout(() => {
        fail(new GodoMasterError(`Editor bridge did not respond within ${this.timeoutMs}ms.`, {
          code: "EDITOR_BRIDGE_UNAVAILABLE",
          retryable: true,
        }));
      }, this.timeoutMs);
      socket.setEncoding("utf8");
      socket.once("connect", () => {
        socket.write(`${JSON.stringify({
          id,
          method,
          token: this.config.token ?? "",
          params,
        })}\n`);
      });
      socket.on("data", (chunk: string) => {
        if (settled) return;
        bytes += Buffer.byteLength(chunk, "utf8");
        if (bytes > MAX_RESPONSE_BYTES) {
          fail(new GodoMasterError("Editor bridge response exceeded the 2 MiB limit.", {
            code: "EDITOR_BRIDGE_ERROR",
          }));
          return;
        }
        buffer += chunk;
        while (true) {
          const newline = buffer.indexOf("\n");
          if (newline < 0) return;
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          let message: EditorBridgeResponse;
          try {
            message = JSON.parse(line) as EditorBridgeResponse;
          } catch {
            fail(new GodoMasterError("Editor bridge returned invalid JSON.", { code: "EDITOR_BRIDGE_ERROR" }));
            return;
          }
          if (message.id !== id) continue;
          if (message.ok !== true) {
            const editorCode = typeof message.error?.code === "string" ? message.error.code : "UNKNOWN";
            const editorMessage = typeof message.error?.message === "string" ? message.error.message : "Editor bridge request failed.";
            fail(new GodoMasterError(editorMessage, {
              code: "EDITOR_BRIDGE_ERROR",
              details: { editorCode },
            }));
            return;
          }
          settled = true;
          clearTimeout(timer);
          socket.destroy();
          resolve(message.result as T);
          return;
        }
      });
      socket.once("error", (error) => {
        fail(new GodoMasterError(`Editor bridge is unavailable at ${this.config.host}:${this.config.port}: ${error.message}`, {
          code: "EDITOR_BRIDGE_UNAVAILABLE",
          retryable: true,
          cause: error,
        }));
      });
    });
  }
}
