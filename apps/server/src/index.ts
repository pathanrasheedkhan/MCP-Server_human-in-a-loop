
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";

import {
  registerServiceTools,
} from "./mcp/tools/service.tools.js";

import {
  registerDeploymentTools,
} from "./mcp/tools/deployment.tools.js";

import {
  registerApprovalTools,
} from "./mcp/tools/approval.tools.js";
import { registerExecutionTools } from "./mcp/tools/execution.tools.js";

// const server = new McpServer({
//   name: "secureops-mcp",
//   version: "1.0.0",
// });
const server = new McpServer({
  name: "local-infrastructure-simulator",
  version: "1.0.0"
});

registerServiceTools(server);
registerDeploymentTools(server);
registerApprovalTools(server);
registerExecutionTools(server);

async function main() {
  const transport = new StdioServerTransport();

  await server.connect(transport);

  console.error("SecureOps MCP server running");
  console.error("Registered 8 MCP tools");
}

main().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
