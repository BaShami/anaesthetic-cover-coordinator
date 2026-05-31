import { createServiceClient } from "@/lib/supabase/service";
import { requestEndIso } from "@/lib/timezone";
import type { CoverRequest, Doctor } from "@/lib/database.types";

export type CoverCandidate = {
  doctor: Doctor;
  familiar: boolean;
  free: boolean;
};

export async function findCandidates(requestId: string): Promise<CoverCandidate[]> {
  const supabase = createServiceClient();

  const { data: request, error } = await supabase
    .from("requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (error || !request) {
    throw new Error("Request not found");
  }

  const req = request as CoverRequest;
  const slotEnd = requestEndIso(req.starts_at, req.duration_min);

  const { data: doctors } = await supabase
    .from("doctors")
    .select("*")
    .eq("active", true);

  const { data: blocks } = await supabase
    .from("availability_blocks")
    .select("doctor_id, starts_at, ends_at")
    .eq("confirmed", true)
    .lt("starts_at", slotEnd)
    .gt("ends_at", req.starts_at);

  const busyDoctorIds = new Set((blocks ?? []).map((b) => b.doctor_id));

  const { data: assignments } = await supabase
    .from("assignments")
    .select("doctor_id, requests(starts_at, duration_min)")
    .eq("status", "confirmed");

  for (const row of assignments ?? []) {
    const raw = row.requests;
    const reqRow = Array.isArray(raw) ? raw[0] : raw;
    if (!reqRow?.starts_at) continue;
    const end = requestEndIso(reqRow.starts_at, reqRow.duration_min);
    if (reqRow.starts_at < slotEnd && end > req.starts_at) {
      busyDoctorIds.add(row.doctor_id as string);
    }
  }

  const candidates: CoverCandidate[] = [];

  for (const doc of (doctors ?? []) as Doctor[]) {
    const familiar = doc.home_hospitals.includes(req.hospital);
    const free = !busyDoctorIds.has(doc.id);
    if (!free) continue;
    candidates.push({ doctor: doc, familiar, free });
  }

  candidates.sort((a, b) => {
    if (a.familiar !== b.familiar) return a.familiar ? -1 : 1;
    return b.doctor.rate_pct - a.doctor.rate_pct;
  });

  return candidates;
}
