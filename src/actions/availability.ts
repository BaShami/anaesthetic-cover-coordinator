"use server";

import { revalidatePath } from "next/cache";
import { DateTime } from "luxon";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getDoctorConflicts } from "@/lib/conflicts";
import { sendWhatsApp } from "@/lib/make/outbound";
import { ZONE, formatSast } from "@/lib/timezone";
import type { Doctor } from "@/lib/database.types";

export type BlockActionResult =
  | { ok: true }
  | { ok: false; error: string }
  | { ok: false; needsOverride: true; conflicts: Awaited<ReturnType<typeof getDoctorConflicts>> };

export async function upsertAdminBlock(
  doctorId: string,
  startsAtLocal: string,
  endsAtLocal: string,
  override = false,
  blockId?: string,
): Promise<BlockActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated" };

  const startsAt = DateTime.fromISO(startsAtLocal, { zone: ZONE }).toUTC().toISO()!;
  const endsAt = DateTime.fromISO(endsAtLocal, { zone: ZONE }).toUTC().toISO()!;

  if (endsAt <= startsAt) {
    return { ok: false, error: "End must be after start" };
  }

  const conflicts = await getDoctorConflicts(doctorId, startsAt, endsAt);
  if (conflicts.length > 0 && !override && !blockId) {
    return { ok: false, needsOverride: true, conflicts };
  }

  const service = createServiceClient();
  const { data: doctor } = await service
    .from("doctors")
    .select("*")
    .eq("id", doctorId)
    .single();

  if (!doctor) return { ok: false, error: "Doctor not found" };

  if (blockId) {
    await service
      .from("availability_blocks")
      .update({ starts_at: startsAt, ends_at: endsAt, source: "admin", confirmed: true })
      .eq("id", blockId);
  } else {
    await service.from("availability_blocks").insert({
      doctor_id: doctorId,
      starts_at: startsAt,
      ends_at: endsAt,
      kind: "blocked",
      source: "admin",
      confirmed: true,
      raw_text: "Added by practice manager",
    });
  }

  const doc = doctor as Doctor;
  await sendWhatsApp({
    to: doc.wa_number,
    text: `Your practice manager marked you busy ${formatSast(startsAt)} – ${formatSast(endsAt, "HH:mm")} on the roster.`,
    doctorId: doc.id,
  });

  revalidatePath("/board");
  return { ok: true };
}

export async function deleteAvailabilityBlock(blockId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated" };

  const service = createServiceClient();
  await service.from("availability_blocks").delete().eq("id", blockId);
  revalidatePath("/board");
  return { ok: true };
}
