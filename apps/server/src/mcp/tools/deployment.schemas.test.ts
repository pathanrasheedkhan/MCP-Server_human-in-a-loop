
import { describe, it, expect } from "vitest";

import {
  createDeploymentSchema,
  restartServiceSchema,
  rollbackDeploymentSchema,
} from "./deployment.schemas.js";

describe("Deployment input schemas", () => {
  describe("createDeploymentSchema", () => {
    const validInput = {
      serviceName: "payment-api",
      version: "2.0.0",
      environment: "staging",
    };

    it("accepts valid deployment input", () => {
      expect(createDeploymentSchema.safeParse(validInput).success).toBe(true);
    });

    it("rejects an empty service name", () => {
      expect(
        createDeploymentSchema.safeParse({
          ...validInput,
          serviceName: "",
        }).success
      ).toBe(false);
    });

    it("rejects whitespace-only service names", () => {
      expect(
        createDeploymentSchema.safeParse({
          ...validInput,
          serviceName: "   ",
        }).success
      ).toBe(false);
    });

    it("rejects service names longer than 100 characters", () => {
      expect(
        createDeploymentSchema.safeParse({
          ...validInput,
          serviceName: "a".repeat(101),
        }).success
      ).toBe(false);
    });

    it("rejects versions longer than 50 characters", () => {
      expect(
        createDeploymentSchema.safeParse({
          ...validInput,
          version: "a".repeat(51),
        }).success
      ).toBe(false);
    });

    it("rejects an unsupported environment", () => {
      expect(
        createDeploymentSchema.safeParse({
          ...validInput,
          environment: "testing",
        }).success
      ).toBe(false);
    });

    it("trims whitespace from valid input", () => {
      const result = createDeploymentSchema.safeParse({
        ...validInput,
        serviceName: "  payment-api  ",
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.serviceName).toBe("payment-api");
      }
    });
  });

  describe("restartServiceSchema", () => {
    const validInput = {
      serviceName: "payment-api",
      reason: "Restart required after configuration update",
    };

    it("accepts valid restart input", () => {
      expect(restartServiceSchema.safeParse(validInput).success).toBe(true);
    });

    it("rejects whitespace-only service names", () => {
      expect(
        restartServiceSchema.safeParse({
          ...validInput,
          serviceName: "   ",
        }).success
      ).toBe(false);
    });

    it("rejects reasons shorter than 10 characters", () => {
      expect(
        restartServiceSchema.safeParse({
          ...validInput,
          reason: "   short   ",
        }).success
      ).toBe(false);
    });

    it("rejects reasons longer than 500 characters", () => {
      expect(
        restartServiceSchema.safeParse({
          ...validInput,
          reason: "a".repeat(501),
        }).success
      ).toBe(false);
    });
  });

  describe("rollbackDeploymentSchema", () => {
    const validInput = {
      serviceName: "payment-api",
      targetVersion: "1.0.0",
      reason: "Rollback required due to production deployment failure",
    };

    it("accepts valid rollback input", () => {
      expect(rollbackDeploymentSchema.safeParse(validInput).success).toBe(true);
    });

    it("rejects an empty target version", () => {
      expect(
        rollbackDeploymentSchema.safeParse({
          ...validInput,
          targetVersion: "",
        }).success
      ).toBe(false);
    });

    it("rejects whitespace-only reasons", () => {
      expect(
        rollbackDeploymentSchema.safeParse({
          ...validInput,
          reason: "          ",
        }).success
      ).toBe(false);
    });
  });
});