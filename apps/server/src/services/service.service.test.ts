import { describe, it, expect } from "vitest";

import {
  getServiceStatus,
  getApplicationLogs,
} from "./service.service.js";

describe("getServiceStatus", () => {
  it("should return payment-api details", () => {
    const result = getServiceStatus("payment-api");

    expect(result).toEqual({
      name: "payment-api",
      status: "running",
      environment: "production",
      version: "1.0.0",
    });
  });

  it("should return undefined for an unknown service", () => {
    const result = getServiceStatus("unknown-api");

    expect(result).toBeUndefined();
  });
});

describe("getApplicationLogs", () => {
  it("should return all logs for a service", () => {
    const result = getApplicationLogs("payment-api");

    expect(result).toHaveLength(2);
  });

  it("should filter logs by level", () => {
    const result = getApplicationLogs(
      "notification-api",
      "ERROR"
    );

    expect(result).toHaveLength(1);
    expect(result[0].message).toBe(
      "SMTP connection timeout"
    );
  });

  it("should return an empty array for a service with no logs", () => {
    const result = getApplicationLogs("unknown-api");

    expect(result).toEqual([]);
  });
  it("should return only WARN logs when filtering by WARN", () => {
  const result = getApplicationLogs(
    "notification-api",
    "WARN"
  );

  expect(result).toHaveLength(1);
  expect(result[0].message).toBe(
    "Retrying notification delivery"
  );
});

it("should return an empty array when no logs match the requested level", () => {
  const result = getApplicationLogs(
    "payment-api",
    "ERROR"
  );

  expect(result).toEqual([]);
});

});