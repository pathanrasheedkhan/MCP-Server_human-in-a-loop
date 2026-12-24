
// import { McpServer } from "@modelcontextprotocol/server";
// import * as z from "zod/v4";

// import {
//   services,
//   applicationLogs,
// } from "../../data/mock-data.js";

// export function registerServiceTools(server: McpServer) {

//   // TOOL 1: Get service status
//   server.registerTool(
//     "get_service_status",
//     {
//       title: "Get Service Status",
//       description:
//         "Get the current status, environment and version of an application service.",
//       inputSchema: z.object({
//         serviceName: z.string().min(1),
//       }),
//       annotations: {
//         readOnlyHint: true,
//         destructiveHint: false,
//         openWorldHint: false,
//       },
//     },
//     async ({ serviceName }) => {

//       const service = services.find(
//         (item) => item.name === serviceName
//       );

//       if (!service) {
//         return {
//           content: [
//             {
//               type: "text",
//               text: `Service ${serviceName} not found.`,
//             },
//           ],
//           isError: true,
//         };
//       }

//       return {
//         content: [
//           {
//             type: "text",
//             text: JSON.stringify(service, null, 2),
//           },
//         ],
//       };
//     }
//   );

//   // TOOL 2: Read application logs
//   server.registerTool(
//     "read_application_logs",
//     {
//       title: "Read Application Logs",
//       description:
//         "Read application logs for a specified service. Optionally filter by log level.",
//       inputSchema: z.object({
//         serviceName: z.string().min(1),
//         level: z.enum(["INFO", "WARN", "ERROR"]).optional(),
//       }),
//       annotations: {
//         readOnlyHint: true,
//         destructiveHint: false,
//         openWorldHint: false,
//       },
//     },
//     async ({ serviceName, level }) => {

//       let logs = applicationLogs.filter(
//         (log) => log.service === serviceName
//       );

//       if (level) {
//         logs = logs.filter(
//           (log) => log.level === level
//         );
//       }

//       return {
//         content: [
//           {
//             type: "text",
//             text: JSON.stringify(logs, null, 2),
//           },
//         ],
//       };
//     }
//   );
// }
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

import {
  getServiceStatus,
  getApplicationLogs,
} from "../../services/service.service.js";

export function registerServiceTools(server: McpServer) {
  server.registerTool(
    "get_service_status",
    {
      title: "Get Service Status",
      description:
        "Get the current status, environment and version of an application service.",
      inputSchema: z.object({
        serviceName: z.string().min(1),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ serviceName }) => {
      const service = getServiceStatus(serviceName);

      if (!service) {
        return {
          content: [
            {
              type: "text",
              text: `Service ${serviceName} not found.`,
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(service, null, 2),
          },
        ],
      };
    }
  );

  server.registerTool(
    "read_application_logs",
    {
      title: "Read Application Logs",
      description:
        "Read application logs for a specified service. Optionally filter by log level.",
      inputSchema: z.object({
        serviceName: z.string().min(1),
        level: z.enum(["INFO", "WARN", "ERROR"]).optional(),
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async ({ serviceName, level }) => {
      const logs = getApplicationLogs(serviceName, level);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(logs, null, 2),
          },
        ],
      };
    }
  );
}