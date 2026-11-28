import { generateObject } from "ai";
import { z } from "zod";
import { DateTime } from "luxon";
import { getModel } from "@/lib/ai/provider";
import { flexibleIsoDateTimeSchema } from "@/lib/ai/iso-datetime";
import { createServiceClient } from "@/lib/supabase/service";
import { nowSast, ZONE } from "@/lib/timezone";
import type { AvailabilityBlock } from "@/lib/database.types";

export const availabilitySchema = z.object({
  blocks: z.array(
    z.object({
      starts_at: flexibleIsoDateTimeSchema,
      ends_at: flexibleIsoDateTimeSchema,
      recurring: z.boolean().optional(),
      note: z.string().optional(),
    }),
  ),
  summary: z.string(),
  needs_clarification: z.boolean(),
  clarification_question: z.string().optional(),
});

export type ParsedAvailability = z.infer<typeof availabilitySchema>;

export async function parseAvailability(
  text: string,
  doctorId: string,
): Promise<ParsedAvailability> {
  const supabase = createServiceClient();
  const today = nowSast().toISODate();
  const windowEnd = nowSast().plus({ weeks: 8 }).toUTC().toISO();

  const { data: existing } = await supabase
    .from("availability_blocks")
    .select("starts_at, ends_at, raw_text")
    .eq("doctor_id", doctorId)
    .eq("confirmed", true)
    .gte("starts_at", nowSast().toUTC().toISO())
    .lte("starts_at", windowEnd)
    .order("starts_at");

  const confirmedSummary = ((existing ?? []) as Pick<AvailabilityBlock, "starts_at" | "ends_at" | "raw_text">[])
    .map((b) => {
      const s = DateTime.fromISO(b.starts_at, { zone: "utc" }).setZone(ZONE);
      const e = DateTime.fromISO(b.ends_at, { zone: "utc" }).setZone(ZONE);
      return `${s.toFormat("ccc d MMM HH:mm")}–${e.toFormat("HH:mm")}${b.raw_text ? ` (${b.raw_text})` : ""}`;
    })
    .join("; ");

  const { object } = await generateObject({
    model: getModel(),
    schema: availabilitySchema,
    system: `You parse anaesthetist availability messages for a South African practice.
Timezone: Africa/Johannesburg (SAST). Today is ${today}.

Rules:
- Doctors are AVAILABLE by default. Only output blocks when they say they are busy, unavailable, tied up, on leave, etc.
- Resolve relative dates (Thursday, next week, at three) against today in SAST.
- Output starts_at and ends_at as ISO 8601 UTC (Z suffix).
- If recurring (e.g. every Monday), set recurring:true and include ONE week's instance; the app will expand.
- needs_clarification:true only when the time or date cannot be determined.
- summary: plain English reflect-back for WhatsApp confirmation.`,
    prompt: `Message: "${text}"

Existing confirmed busy blocks (next 8 weeks): ${confirmedSummary || "none"}`,
  });

  return expandRecurring(object);
}

function expandRecurring(parsed: ParsedAvailability): ParsedAvailability {
  const expanded: ParsedAvailability["blocks"] = [];

  for (const block of parsed.blocks) {
    if (!block.recurring) {
      expanded.push(block);
      continue;
    }
    const start = DateTime.fromISO(block.starts_at, { zone: "utc" });
    const end = DateTime.fromISO(block.ends_at, { zone: "utc" });
    const duration = end.diff(start);

    for (let w = 0; w < 8; w++) {
      const s = start.plus({ weeks: w });
      const e = s.plus(duration);
      expanded.push({
        starts_at: s.toISO()!,
        ends_at: e.toISO()!,
        note: block.note,
      });
    }
  }

  return { ...parsed, blocks: expanded };
}
