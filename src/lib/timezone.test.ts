import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  formatSast,
  nextThursdayFridaySast,
  nextWeekdaySast,
  ZONE,
} from "@/lib/timezone";
import { availabilityParseClarification } from "@/lib/intents/process-inbound";

function sast(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
): DateTime {
  return DateTime.fromObject(
    { year, month, day, hour, minute },
    { zone: ZONE },
  );
}

describe("nextThursdayFridaySast edge cases", () => {
  it("when today is Thursday, Thursday is today and Friday is tomorrow", () => {
    // 2026-11-26 is Thursday in SAST
    const from = sast(2026, 11, 26, 9);
    expect(from.weekday).toBe(4);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-11-26");
    expect(friday.toISODate()).toBe("2026-11-27");
    expect(availabilityParseClarification(from)).toContain("Thu 26 Nov");
    expect(availabilityParseClarification(from)).toContain("Fri 27 Nov");
  });

  it("when today is Friday, Thursday is next week and Friday follows it", () => {
    // 2026-11-27 is Friday in SAST
    const from = sast(2026, 11, 27, 15);
    expect(from.weekday).toBe(5);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-12-03");
    expect(friday.toISODate()).toBe("2026-12-04");
    // nextWeekdaySast(5) on Friday is today, but next Thu/Fri pair starts at next Thu
    expect(nextWeekdaySast(5, from).toISODate()).toBe("2026-11-27");
  });

  it("just before midnight SAST stays on the current calendar day", () => {
    // 2026-11-28 Sat 23:59 SAST
    const from = sast(2026, 11, 28, 23, 59);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-12-03");
    expect(friday.toISODate()).toBe("2026-12-04");
  });

  it("just after midnight SAST uses the new calendar day", () => {
    // 2026-11-29 Sun 00:01 SAST
    const from = sast(2026, 11, 29, 0, 1);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-12-03");
    expect(friday.toISODate()).toBe("2026-12-04");
  });

  it("month end rolls into the next month", () => {
    // 2026-11-30 Mon → next Thu 3 Dec, Fri 4 Dec
    const from = sast(2026, 11, 30, 12);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-12-03");
    expect(friday.toISODate()).toBe("2026-12-04");
    const copy = availabilityParseClarification(from);
    expect(copy).toContain("Thu 3 Dec");
    expect(copy).toContain("Fri 4 Dec");
  });

  it("year end rolls into the next year", () => {
    // 2026-12-31 Thu → Thursday is today, Friday is 2027-01-01
    const from = sast(2026, 12, 31, 18);
    expect(from.weekday).toBe(4);
    const { thursday, friday } = nextThursdayFridaySast(from);
    expect(thursday.toISODate()).toBe("2026-12-31");
    expect(friday.toISODate()).toBe("2027-01-01");
    const copy = availabilityParseClarification(from);
    expect(copy).toContain("Thu 31 Dec");
    expect(copy).toContain("Fri 1 Jan");
  });

  it("locks weekday/month abbreviations to en-GB", () => {
    const from = sast(2026, 11, 28, 12);
    const copy = availabilityParseClarification(from);
    // en-GB: Thu / Fri / Dec (not locale-dependent abbreviations)
    expect(copy).toMatch(/Busy Thu 3 Dec 07:00–13:00/);
    expect(copy).toMatch(/Off all day Fri 4 Dec/);
  });
});

describe("formatSast en-GB locale", () => {
  it("formats cover confirmation times with en-GB weekday/month", () => {
    // 2026-12-03 07:00Z = 09:00 SAST on Thursday 3 Dec
    expect(formatSast("2026-12-03T07:00:00Z")).toBe("Thu 3 Dec, 09:00");
  });

  it("formats board-style weekday labels with en-GB", () => {
    const thursday = sast(2026, 12, 3);
    expect(thursday.toFormat("ccc", { locale: "en-GB" })).toBe("Thu");
  });
});
