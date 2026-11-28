import { describe, expect, it } from "vitest";
import { secretsEqual } from "@/lib/security/secrets";

describe("secretsEqual", () => {
  it("returns true for equal secrets", () => {
    expect(secretsEqual("shared-secret", "shared-secret")).toBe(true);
  });

  it("returns false for unequal secrets of equal length", () => {
    expect(secretsEqual("shared-secret", "shared-secreX")).toBe(false);
  });

  it("returns false for unequal lengths without throwing", () => {
    expect(secretsEqual("short", "much-longer-secret")).toBe(false);
  });

  it("fails closed when expected or provided is missing", () => {
    expect(secretsEqual("anything", undefined)).toBe(false);
    expect(secretsEqual("anything", null)).toBe(false);
    expect(secretsEqual("anything", "")).toBe(false);
    expect(secretsEqual(null, "secret")).toBe(false);
    expect(secretsEqual(undefined, "secret")).toBe(false);
    expect(secretsEqual("", "secret")).toBe(false);
    expect(secretsEqual(null, undefined)).toBe(false);
  });
});
