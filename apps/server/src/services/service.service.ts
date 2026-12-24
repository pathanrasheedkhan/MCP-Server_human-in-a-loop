import {
  services,
  applicationLogs,
} from "../data/mock-data.js";

export function getServiceStatus(serviceName: string) {
  return services.find(
    (service) => service.name === serviceName
  );
}

export function getApplicationLogs(
  serviceName: string,
  level?: "INFO" | "WARN" | "ERROR"
) {
  let logs = applicationLogs.filter(
    (log) => log.service === serviceName
  );

  if (level) {
    logs = logs.filter(
      (log) => log.level === level
    );
  }

  return logs;
}