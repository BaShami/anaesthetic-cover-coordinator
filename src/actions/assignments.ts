"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { getDoctorConflicts, type DoctorConflict } from "@/lib/conflicts";
import { findCandidates } from "@/lib/matching/find-candidates";
import { sendWhatsApp } from "@/lib/make/outbound";
import { formatSast, requestEndIso } from "@/lib/timezone";
import type { CoverRequest, Doctor } from "@/lib/database.types";

export type AssignResult =
  | { ok: true }
  | { ok: false; error: string }
  | { ok: false; needsOverride: true; conflicts: DoctorConflict[] };

export async function findCoverCandidates(requestId: string) {
  return findCandidates(requestId);
}

export async function assignDoctorToRequest(
  requestId: string,
  doctorId: string,
  override = false,
): Promise<AssignResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not authenticated" };

  const service = createServiceClient();
  const { data: request } = await service
    .from("requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (!request) return { ok: false, error: "Request not found" };
  const req = request as CoverRequest;
  if (req.status !== "open") return { ok: false, error: "Request is no longer open" };

  const slotEnd = requestEndIso(req.starts_at, req.duration_min);
  const conflicts = await getDoctorConflicts(doctorId, req.starts_at, slotEnd);
  if (conflicts.length > 0 && !override) {
    return { ok: false, needsOverride: true, conflicts };
  }

  const { data: doctor } = await service
    .from("doctors")
    .select("*")
    .eq("id", doctorId)
    .single();

  if (!doctor) return { ok: false, error: "Doctor not found" };

  const { data: claimed } = await service
    .from("requests")
    .update({ status: "assigned" })
    .eq("id", requestId)
    .eq("status", "open")
    .select("id")
    .maybeSingle();

  if (!claimed) return { ok: false, error: "Slot was filled by someone else" };

  await service.from("assignments").insert({
    request_id: requestId,
    doctor_id: doctorId,
    status: "confirmed",
    approved_by: user.id,
  });

  const doc = doctor as Doctor;
  const notifyText = override
    ? `The practice manager assigned you to ${req.hospital} ${req.specialty} with Dr ${req.surgeon} on ${formatSast(req.starts_at)} (override applied).`
    : `You've been booked for ${req.hospital} ${req.specialty} with Dr ${req.surgeon} on ${formatSast(req.starts_at)}.`;

  await sendWhatsApp({
    to: doc.wa_number,
    text: notifyText,
    doctorId: doc.id,
  });

  revalidatePath("/board");
  revalidatePath(`/board/request/${requestId}`);
  return { ok: true };
}
