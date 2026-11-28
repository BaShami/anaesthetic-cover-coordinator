import { describe, expect, it } from "vitest";
import { z } from "zod";
import { flexibleIsoDateTimeSchema } from "@/lib/ai/iso-datetime";
import { availabilitySchema } from "@/lib/ai/availability-parser";

describe("flexibleIsoDateTimeSchema", () => {
  const accepted = [
    "2026-11-28T10:00Z",
    "2026-11-28T10:00:00Z",
    "2026-11-28T10:00:00.000Z",
    "2026-11-28T10:00:00+01:00",
    "2026-11-28T10:00+01:00",
    "2026-11-28T10:00:00.123+01:00",
    "2026-11-28T10:00:00.123Z",
  ];

  it.each(accepted)("accepts %s", (value) => {
    const result = flexibleIsoDateTimeSchema.safeParse(value);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(value);
    }
  });

  it("rejects non-ISO values", () => {
    expect(flexibleIsoDateTimeSchema.safeParse("not-a-date").success).toBe(
      false,
    );
    expect(flexibleIsoDateTimeSchema.safeParse("2026-11-28").success).toBe(
      false,
    );
  });

  it("accepts minute-only and offset variants in availabilitySchema blocks", () => {
    const result = availabilitySchema.safeParse({
      blocks: [
        {
          starts_at: "2026-11-28T10:00Z",
          ends_at: "2026-11-28T11:00+01:00",
        },
        {
          starts_at: "2026-11-28T10:00:00.000Z",
          ends_at: "2026-11-28T10:00:00+01:00",
        },
      ],
      summary: "Busy mid-morning",
      needs_clarification: false,
    });

    expect(result.success).toBe(true);
  });

  it("is stricter than default z.string().datetime() for model outputs", () => {
    const strict = z.string().datetime();
    expect(strict.safeParse("2026-11-28T10:00Z").success).toBe(false);
    expect(strict.safeParse("2026-11-28T10:00:00+01:00").success).toBe(false);
    expect(flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00Z").success).toBe(
      true,
    );
    expect(
      flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00:00+01:00").success,
    ).toBe(true);
  });
});
