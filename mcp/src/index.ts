import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { resolveConfig } from "./config.js";
import { createServer } from "./server.js";

async function main(): Promise<void> {
  const config = resolveConfig();
  const server = await createServer(config);
  await server.connect(new StdioServerTransport());
  console.error("GodoMaster MCP ready over stdio.");

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await server.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
});
