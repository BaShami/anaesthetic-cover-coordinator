import { describe, expect, it } from "vitest";
import { z } from "zod";
import { flexibleIsoDateTimeSchema } from "@/lib/ai/iso-datetime";
import { availabilitySchema } from "@/lib/ai/availability-parser";

describe("flexibleIsoDateTimeSchema", () => {
  it("accepts minute-only Z: 2026-11-28T10:00Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00Z");
    expect(result.success).toBe(true);
  });

  it("accepts seconds Z: 2026-11-28T10:00:00Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00:00Z");
    expect(result.success).toBe(true);
  });

  it("accepts milliseconds Z: 2026-11-28T10:00:00.123Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00:00.123Z",
    );
    expect(result.success).toBe(true);
  });

  it("accepts minute-only offset: 2026-11-28T10:00+01:00", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00+01:00",
    );
    expect(result.success).toBe(true);
  });

  it("accepts seconds with offset: 2026-11-28T10:00:00+01:00", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00:00+01:00",
    );
    expect(result.success).toBe(true);
  });

  it("documents that precision:-1 alone rejects seconds (union is required)", () => {
    const minuteOnly = z.iso.datetime({ offset: true, precision: -1 });
    expect(minuteOnly.safeParse("2026-11-28T10:00Z").success).toBe(true);
    expect(minuteOnly.safeParse("2026-11-28T10:00:00Z").success).toBe(false);
    expect(minuteOnly.safeParse("2026-11-28T10:00:00.123Z").success).toBe(
      false,
    );

    // Default (no precision) rejects minute-only:
    const secondsOrMs = z.iso.datetime({ offset: true });
    expect(secondsOrMs.safeParse("2026-11-28T10:00Z").success).toBe(false);
    expect(secondsOrMs.safeParse("2026-11-28T10:00:00Z").success).toBe(true);
  });

  it("rejects non-ISO values", () => {
    expect(flexibleIsoDateTimeSchema.safeParse("not-a-date").success).toBe(
      false,
    );
    expect(flexibleIsoDateTimeSchema.safeParse("2026-11-28").success).toBe(
      false,
    );
  });

  it("accepts these variants inside availabilitySchema blocks", () => {
    const result = availabilitySchema.safeParse({
      blocks: [
        {
          starts_at: "2026-11-28T10:00Z",
          ends_at: "2026-11-28T10:00+01:00",
        },
        {
          starts_at: "2026-11-28T10:00:00Z",
          ends_at: "2026-11-28T10:00:00.123Z",
        },
        {
          starts_at: "2026-11-28T10:00:00+01:00",
          ends_at: "2026-11-28T11:00:00+01:00",
        },
      ],
      summary: "Busy mid-morning",
      needs_clarification: false,
    });

    expect(result.success).toBe(true);
  });

  it("is looser than default z.string().datetime() for model outputs", () => {
    const strict = z.string().datetime();
    expect(strict.safeParse("2026-11-28T10:00Z").success).toBe(false);
    expect(strict.safeParse("2026-11-28T10:00:00+01:00").success).toBe(false);
  });
});
