import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  flexibleIsoDateTimeSchema,
  hasTimezoneOffset,
  naiveSastToUtcIso,
  warnIfNaiveDatetime,
} from "@/lib/ai/iso-datetime";
import { availabilitySchema } from "@/lib/ai/availability-parser";

describe("flexibleIsoDateTimeSchema", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts minute-only Z: 2026-11-28T10:00Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00Z");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T10:00Z");
    }
  });

  it("accepts seconds Z: 2026-11-28T10:00:00Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00:00Z");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T10:00:00Z");
    }
  });

  it("accepts milliseconds Z: 2026-11-28T10:00:00.123Z", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00:00.123Z",
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T10:00:00.123Z");
    }
  });

  it("accepts minute-only offset: 2026-11-28T10:00+01:00", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00+01:00",
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T10:00+01:00");
    }
  });

  it("accepts seconds with offset: 2026-11-28T10:00:00+01:00", () => {
    const result = flexibleIsoDateTimeSchema.safeParse(
      "2026-11-28T10:00:00+01:00",
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T10:00:00+01:00");
    }
  });

  it("interprets naive 2026-11-28T10:00 as SAST → 2026-11-28T08:00Z", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(naiveSastToUtcIso("2026-11-28T10:00")).toBe(
      "2026-11-28T08:00:00.000Z",
    );

    const result = flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("2026-11-28T08:00:00.000Z");
    }

    expect(warn).toHaveBeenCalled();
    const payloads = warn.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(payloads.some((p) => p.event === "naive_iso_datetime")).toBe(true);
  });

  it("leaves Z and offset inputs unchanged", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(flexibleIsoDateTimeSchema.parse("2026-11-28T10:00Z")).toBe(
      "2026-11-28T10:00Z",
    );
    expect(flexibleIsoDateTimeSchema.parse("2026-11-28T10:00:00Z")).toBe(
      "2026-11-28T10:00:00Z",
    );
    expect(flexibleIsoDateTimeSchema.parse("2026-11-28T10:00+02:00")).toBe(
      "2026-11-28T10:00+02:00",
    );
    expect(flexibleIsoDateTimeSchema.parse("2026-11-28T10:00:00+01:00")).toBe(
      "2026-11-28T10:00:00+01:00",
    );

    expect(warn).not.toHaveBeenCalled();
  });

  it("accepts naive local datetimes and logs a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00").success).toBe(
      true,
    );
    expect(
      flexibleIsoDateTimeSchema.safeParse("2026-11-28T10:00:00").success,
    ).toBe(true);

    expect(warn).toHaveBeenCalled();
    const payloads = warn.mock.calls.map((c) => JSON.parse(String(c[0])));
    expect(payloads.some((p) => p.event === "naive_iso_datetime")).toBe(true);
  });

  it("does not warn for offset-aware datetimes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(hasTimezoneOffset("2026-11-28T10:00:00Z")).toBe(true);
    warnIfNaiveDatetime("2026-11-28T10:00:00Z");
    expect(warn).not.toHaveBeenCalled();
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
        {
          starts_at: "2026-11-28T10:00",
          ends_at: "2026-11-28T13:00",
        },
      ],
      summary: "Busy mid-morning",
      needs_clarification: false,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.blocks[3].starts_at).toBe("2026-11-28T08:00:00.000Z");
      expect(result.data.blocks[3].ends_at).toBe("2026-11-28T11:00:00.000Z");
    }
  });

  it("is looser than default z.string().datetime() for model outputs", () => {
    const strict = z.string().datetime();
    expect(strict.safeParse("2026-11-28T10:00Z").success).toBe(false);
    expect(strict.safeParse("2026-11-28T10:00:00+01:00").success).toBe(false);
  });
});
