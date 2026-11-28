import { z } from "zod";

/**
 * Accept ISO-8601 datetimes the model commonly returns:
 * minute-only (`…T10:00Z`), seconds, milliseconds, `Z`, numeric offsets,
 * and naive local times (no offset). Naive values are accepted so week-1
 * traffic is not dropped, but we warn so they can be monitored.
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
        "Model returned a datetime without timezone offset; treating as local",
    }),
  );
}

export const flexibleIsoDateTimeSchema = z.preprocess((value) => {
  if (typeof value === "string" && !hasTimezoneOffset(value)) {
    warnIfNaiveDatetime(value);
  }
  return value;
}, datetimeVariants);

export type FlexibleIsoDateTime = z.infer<typeof flexibleIsoDateTimeSchema>;
