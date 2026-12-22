import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import { executeApprovedRequest } from "../../services/execution.service.js";
import { getExecutionByRequestId } from "../../services/execution.repository.js";

export function registerExecutionTools(server: McpServer) {
  server.registerTool(
    "execute_approved_request",
    {
      title: "Execute Approved Request",
      description:
        "Start the simulated operation for an approved request. The server verifies approval from SQLite and prevents duplicate execution.",
      inputSchema: z.object({
        requestId: z.string().uuid(),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ requestId }) => {
      try {
        const execution = await executeApprovedRequest(requestId, "mcp");
        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              message: execution.status === "RUNNING"
                ? "Execution accepted or already running"
                : "Execution already completed",
              executionId: execution.id,
              requestId: execution.requestId,
              status: execution.status,
            }, null, 2),
          }],
        };
      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : "Unable to start execution";
        return {
          content: [{ type: "text", text: message }],
          isError: true,
        };
      }
    }
  );

  server.registerTool(
    "get_execution_status",
    {
      title: "Get Execution Status",
      description:
        "Get the persisted execution status and result for an approval request.",
      inputSchema: z.object({
        requestId: z.string().uuid(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ requestId }) => {
      const execution = getExecutionByRequestId(requestId);
      if (!execution) {
        return {
          content: [{
            type: "text",
            text: `No execution record exists for request ${requestId}.`,
          }],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(execution, null, 2) }],
      };
    }
  );
}
