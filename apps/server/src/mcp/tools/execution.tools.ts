
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import {
  executeApprovedRequest,
} from "../../services/execution.service.js";

import {
  getExecutionByRequestId,
} from "../../services/execution.repository.js";

export function registerExecutionTools(server: McpServer) {
  // TOOL 7: Execute an approved request
  server.registerTool(
    "execute_approved_request",
    {
      title: "Execute Approved Request",
      description:
        "Execute an approved infrastructure request. Only approved requests can be executed.",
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
        const execution = await executeApprovedRequest(
          requestId,
          "mcp"
        );

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  message: "Execution started.",
                  executionId: execution.id,
                  requestId: execution.requestId,
                  status: execution.status,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof Error
                  ? error.message
                  : "Execution failed.",
            },
          ],
        };
      }
    }
  );

  // TOOL 8: Get execution status
  server.registerTool(
    "get_execution_status",
    {
      title: "Get Execution Status",
      description:
        "Retrieve the execution status for an approval request.",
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
          isError: true,
          content: [
            {
              type: "text",
              text: `No execution record exists for request ${requestId}.`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(execution, null, 2),
          },
        ],
      };
    }
  );
}