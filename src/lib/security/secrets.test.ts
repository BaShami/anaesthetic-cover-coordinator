import { describe, expect, it } from "vitest";
import { secretsEqual, trimmedEnvSecret } from "@/lib/security/secrets";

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

describe("trimmedEnvSecret", () => {
  it("trims surrounding whitespace from the env value before compare use", () => {
    const env = { INBOUND_WEBHOOK_SECRET: "  secret-value\n" };
    expect(trimmedEnvSecret("INBOUND_WEBHOOK_SECRET", env)).toBe(
      "secret-value",
    );
    expect(
      secretsEqual(
        "secret-value",
        trimmedEnvSecret("INBOUND_WEBHOOK_SECRET", env),
      ),
    ).toBe(true);
  });

  it("returns undefined when unset or only whitespace (fail closed)", () => {
    expect(trimmedEnvSecret("INBOUND_WEBHOOK_SECRET", {})).toBeUndefined();
    expect(
      trimmedEnvSecret("INBOUND_WEBHOOK_SECRET", {
        INBOUND_WEBHOOK_SECRET: "   \n",
      }),
    ).toBeUndefined();
  });
});
