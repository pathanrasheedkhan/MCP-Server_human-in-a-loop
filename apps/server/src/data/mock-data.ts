
export interface Service {
  name: string;
  status: "running" | "stopped" | "unhealthy";
  environment: string;
  version: string;
}

export const services: Service[] = [
  {
    name: "payment-api",
    status: "running",
    environment: "production",
    version: "1.0.0",
  },
  {
    name: "user-api",
    status: "running",
    environment: "production",
    version: "2.1.0",
  },
  {
    name: "notification-api",
    status: "unhealthy",
    environment: "production",
    version: "1.2.0",
  },
];

export const applicationLogs = [
  {
    service: "payment-api",
    level: "INFO",
    message: "Payment service started successfully",
  },
  {
    service: "payment-api",
    level: "INFO",
    message: "Payment request processed",
  },
  {
    service: "notification-api",
    level: "ERROR",
    message: "SMTP connection timeout",
  },
  {
    service: "notification-api",
    level: "WARN",
    message: "Retrying notification delivery",
  },
];
