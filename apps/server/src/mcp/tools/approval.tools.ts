
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

// import {
//   getApprovalRequest,
// } from "../../data/approval-store.js";
import {
  getApprovalRequest,
} from "../../services/approval.service.js";

export function registerApprovalTools(server: McpServer) {

  // TOOL 6: Get approval status
  server.registerTool(
    "get_approval_status",
    {
      title: "Get Approval Status",
      description:
        "Get the current status and details of an approval request.",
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

      const request = getApprovalRequest(requestId);

      if (!request) {
        return {
          content: [
            {
              type: "text",
              text: `Approval request ${requestId} was not found.`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(request, null, 2),
          },
        ],
      };
    }
  );
}
