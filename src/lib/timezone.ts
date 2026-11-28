import { DateTime } from "luxon";

export const ZONE = "Africa/Johannesburg";

export function nowSast(): DateTime {
  return DateTime.now().setZone(ZONE);
}

export function formatSast(iso: string, format = "ccc d MMM, HH:mm"): string {
  return DateTime.fromISO(iso, { zone: "utc" })
    .setZone(ZONE)
    .toFormat(format, { locale: "en-GB" });
}

export function toUtcIso(dt: DateTime): string {
  return dt.toUTC().toISO()!;
}

export function requestEndIso(startsAt: string, durationMin: number): string {
  return DateTime.fromISO(startsAt, { zone: "utc" })
    .plus({ minutes: durationMin })
    .toISO()!;
}

export function weekStartSast(ref?: DateTime): DateTime {
  const d = (ref ?? nowSast()).startOf("day");
  return d.minus({ days: d.weekday - 1 });
}

export function weekDaysSast(weekStart: DateTime): DateTime[] {
  return Array.from({ length: 7 }, (_, i) => weekStart.plus({ days: i }));
}

/** Next occurrence of a Luxon weekday (1=Mon … 7=Sun), including today. */
export function nextWeekdaySast(
  weekday: number,
  from: DateTime = nowSast(),
): DateTime {
  const start = from.setZone(ZONE).startOf("day");
  const delta = (weekday - start.weekday + 7) % 7;
  return start.plus({ days: delta });
}

/** Next Thursday and the Friday that follows it (Africa/Johannesburg). */
export function nextThursdayFridaySast(from: DateTime = nowSast()): {
  thursday: DateTime;
  friday: DateTime;
} {
  const thursday = nextWeekdaySast(4, from);
  const friday = thursday.plus({ days: 1 });
  return { thursday, friday };
}
