import { DateTime } from "luxon";

export const ZONE = "Africa/Johannesburg";

export function nowSast(): DateTime {
  return DateTime.now().setZone(ZONE);
}

export function formatSast(iso: string, format = "ccc d MMM, HH:mm"): string {
  return DateTime.fromISO(iso, { zone: "utc" }).setZone(ZONE).toFormat(format);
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
