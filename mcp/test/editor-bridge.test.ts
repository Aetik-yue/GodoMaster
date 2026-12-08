import assert from "node:assert/strict";
import { createServer, type Server, type Socket } from "node:net";
import test from "node:test";
import { EditorBridgeClient } from "../src/editor/editor-bridge.js";
import { editorStatus } from "../src/editor/editor-tools.js";

async function fakeBridge(t: test.TestContext, token: string | null): Promise<{ port: number; close: () => Promise<void>; requests: Array<Record<string, unknown>> }> {
  const requests: Array<Record<string, unknown>> = [];
  const server: Server = createServer((socket: Socket) => {
    let buffer = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      while (true) {
        const newline = buffer.indexOf("\n");
        if (newline < 0) break;
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        const request = JSON.parse(line) as Record<string, unknown>;
        requests.push(request);
        if (token !== null && request.token !== token) {
          socket.write(`${JSON.stringify({ id: request.id, ok: false, error: { code: "AUTH_FAILED", message: "bad token" } })}\n`);
        } else {
          socket.write(`${JSON.stringify({ id: request.id, ok: true, result: { protocol: 1, editorVersion: "4.7", projectPath: "/tmp/project", editedScenePath: "res://main.tscn", selectedNodePaths: [], playing: false } })}\n`);
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test port.");
  return {
    port: address.port,
    requests,
    close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}

test("editor bridge sends tokenized JSON requests and parses responses", async (t) => {
  const bridge = await fakeBridge(t, "secret");
  t.after(() => bridge.close());
  const client = new EditorBridgeClient({ host: "127.0.0.1", port: bridge.port, token: "secret" });
  const result = await client.request<{ protocol: number }>("status");
  assert.equal(result.protocol, 1);
  assert.equal(bridge.requests[0]?.method, "status");
  assert.equal(bridge.requests[0]?.token, "secret");
});

test("editor bridge reports auth and connection failures honestly", async (t) => {
  const bridge = await fakeBridge(t, "secret");
  t.after(() => bridge.close());
  const badClient = new EditorBridgeClient({ host: "127.0.0.1", port: bridge.port, token: "wrong" });
  await assert.rejects(
    () => badClient.request("status"),
    (error: unknown) => (error as { code?: string }).code === "EDITOR_BRIDGE_ERROR",
  );

  const unavailable = new EditorBridgeClient({ host: "127.0.0.1", port: 1, token: null, timeoutMs: 500 });
  await assert.rejects(
    () => unavailable.request("status"),
    (error: unknown) => (error as { code?: string }).code === "EDITOR_BRIDGE_UNAVAILABLE",
  );
});

test("editorStatus reports disconnected without pretending a bridge exists", async (t) => {
  const bridge = await fakeBridge(t, null);
  t.after(() => bridge.close());
  const client = new EditorBridgeClient({ host: "127.0.0.1", port: 1, token: null, timeoutMs: 500 });
  const status = await editorStatus(client, true);
  assert.equal(status.connected, false);
  assert.ok(status.error?.code);
  await assert.rejects(
    () => editorStatus(client, false),
    (error: unknown) => (error as { code?: string }).code === "EDITOR_BRIDGE_DISABLED",
  );
});
