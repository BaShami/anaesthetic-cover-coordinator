import { DateTime } from "luxon";
import { z } from "zod";
import { ZONE } from "@/lib/timezone";

/**
 * Accept ISO-8601 datetimes the model commonly returns:
 * minute-only (`…T10:00Z`), seconds, milliseconds, `Z`, numeric offsets,
 * and naive local times (no offset). Naive values are interpreted as
 * Africa/Johannesburg (SAST) and converted to UTC so stored times match
 * confirmation copy. We still warn so they can be monitored.
 *
 * Zod's `precision` option is exclusive (minute OR second/ms), so we union
 * minute-precision with the default (seconds + fractional) form.
 */
const datetimeVariants = z.union([
  z.iso.datetime({ offset: true, precision: -1 }),
  z.iso.datetime({ offset: true }),
  z.iso.datetime({ local: true, precision: -1 }),
  z.iso.datetime({ local: true }),
]);

/** True when the ISO string has a `Z` or numeric ±offset suffix. */
export function hasTimezoneOffset(value: string): boolean {
  return /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value);
}

export function warnIfNaiveDatetime(value: string): void {
  if (hasTimezoneOffset(value)) {
    return;
  }
  console.warn(
    JSON.stringify({
      event: "naive_iso_datetime",
      value,
      message:
        "Model returned a datetime without timezone offset; interpreting as Africa/Johannesburg",
    }),
  );
}

/**
 * Interpret a naive ISO datetime as Africa/Johannesburg and return UTC ISO.
 * Returns null if Luxon cannot parse the value.
 */
export function naiveSastToUtcIso(value: string): string | null {
  const dt = DateTime.fromISO(value, { zone: ZONE });
  if (!dt.isValid) {
    return null;
  }
  return dt.toUTC().toISO();
}

export const flexibleIsoDateTimeSchema = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }
  if (hasTimezoneOffset(value)) {
    return value;
  }
  warnIfNaiveDatetime(value);
  return naiveSastToUtcIso(value) ?? value;
}, datetimeVariants);

export type FlexibleIsoDateTime = z.infer<typeof flexibleIsoDateTimeSchema>;
