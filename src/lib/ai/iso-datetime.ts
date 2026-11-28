import { z } from "zod";

/**
 * Accept ISO-8601 datetimes the model commonly returns:
 * minute-only (`…T10:00Z`), seconds, milliseconds, `Z`, and numeric offsets.
 *
 * Zod's `precision` option is exclusive (minute OR second/ms), so we union
 * minute-precision with the default (seconds + fractional) form, both allowing offsets.
 */
export const flexibleIsoDateTimeSchema = z.union([
  z.iso.datetime({ offset: true, precision: -1 }),
  z.iso.datetime({ offset: true }),
]);

export type FlexibleIsoDateTime = z.infer<typeof flexibleIsoDateTimeSchema>;
