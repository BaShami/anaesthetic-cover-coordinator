import { createServiceClient } from "@/lib/supabase/service";
import { requestEndIso } from "@/lib/timezone";
import type { AvailabilityBlock, Assignment, CoverRequest } from "@/lib/database.types";

export type DoctorConflict = {
  type: "block" | "assignment";
  id: string;
  label: string;
  starts_at: string;
  ends_at: string;
};

export async function getDoctorConflicts(
  doctorId: string,
  slotStart: string,
  slotEnd: string,
): Promise<DoctorConflict[]> {
  const supabase = createServiceClient();
  const conflicts: DoctorConflict[] = [];

  const { data: blocks } = await supabase
    .from("availability_blocks")
    .select("*")
    .eq("doctor_id", doctorId)
    .eq("confirmed", true)
    .lt("starts_at", slotEnd)
    .gt("ends_at", slotStart);

  for (const b of (blocks ?? []) as AvailabilityBlock[]) {
    conflicts.push({
      type: "block",
      id: b.id,
      label: `Blocked (${b.source})`,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
    });
  }

  const { data: assignments } = await supabase
    .from("assignments")
    .select("*, requests(*)")
    .eq("doctor_id", doctorId)
    .eq("status", "confirmed");

  for (const row of assignments ?? []) {
    const a = row as Assignment & { requests: CoverRequest | CoverRequest[] };
    const raw = a.requests;
    const req = Array.isArray(raw) ? raw[0] : raw;
    if (!req) continue;
    const end = requestEndIso(req.starts_at, req.duration_min);
    if (req.starts_at < slotEnd && end > slotStart) {
      conflicts.push({
        type: "assignment",
        id: a.id,
        label: `${req.hospital} — ${req.specialty}`,
        starts_at: req.starts_at,
        ends_at: end,
      });
    }
  }

  return conflicts;
}
