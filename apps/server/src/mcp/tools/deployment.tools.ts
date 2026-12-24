
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import {
  createApprovalRequest,
} from "../../services/approval.service.js";

export function registerDeploymentTools(server: McpServer) {
  // TOOL 3: Request deployment
  server.registerTool(
    "create_deployment",
    {
      title: "Request Deployment",
      description:
        "Request a deployment. Creates a pending human approval request. Does not deploy anything.",
      inputSchema: z.object({
        serviceName: z.string().trim().min(1).max(100),
        version: z.string().trim().min(1).max(50),
        environment: z.enum([
          "development",
          "staging",
          "production",
        ]),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ serviceName, version, environment }) => {
      const request = createApprovalRequest(
        "CREATE_DEPLOYMENT",
        {
          serviceName,
          version,
          environment,
        }
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Deployment approval requested.",
                approval: request,
                executionStarted: false,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // TOOL 4: Request service restart
  server.registerTool(
    "restart_service",
    {
      title: "Request Service Restart",
      description:
        "Request a service restart. Creates a pending human approval request. Does not restart the service.",
      inputSchema: z.object({
        serviceName: z.string().trim().min(1).max(100),
        reason: z.string().trim().min(10).max(500),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ serviceName, reason }) => {
      const request = createApprovalRequest(
        "RESTART_SERVICE",
        {
          serviceName,
          reason,
        }
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Service restart approval requested.",
                approval: request,
                executionStarted: false,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // TOOL 5: Request deployment rollback
  server.registerTool(
    "rollback_deployment",
    {
      title: "Request Deployment Rollback",
      description:
        "Request a deployment rollback. Creates a pending human approval request. Does not execute rollback.",
      inputSchema: z.object({
        serviceName: z.string().trim().min(1).max(100),
        targetVersion: z.string().trim().min(1).max(50),
        reason: z.string().trim().min(10).max(500),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async ({ serviceName, targetVersion, reason }) => {
      const request = createApprovalRequest(
        "ROLLBACK_DEPLOYMENT",
        {
          serviceName,
          targetVersion,
          reason,
        }
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                message: "Rollback approval requested.",
                approval: request,
                executionStarted: false,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );
}
