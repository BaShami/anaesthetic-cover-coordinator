import { randomUUID } from "crypto";
import { createServiceClient } from "@/lib/supabase/service";
import { parseAvailability } from "@/lib/ai/availability-parser";
import { classifyIntent } from "@/lib/ai/classify-intent";
import {
  isStructuredAiGenerationError,
  UnparseableAvailabilityError,
} from "@/lib/intents/inbound-errors";
import { sendWhatsApp } from "@/lib/make/outbound";
import { formatSast } from "@/lib/timezone";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

const CONFIRM_BUTTONS = [
  { id: "confirm_availability", label: "Yes" },
  { id: "edit_availability", label: "Edit" },
];

async function latestUnconfirmedProposalId(doctorId: string): Promise<string | null> {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("availability_blocks")
    .select("proposal_id, created_at")
    .eq("doctor_id", doctorId)
    .eq("confirmed", false)
    .not("proposal_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);

  return data?.[0]?.proposal_id ?? null;
}

export async function handleConfirmAvailability(doctor: Doctor): Promise<void> {
  const supabase = createServiceClient();
  const proposalId = await latestUnconfirmedProposalId(doctor.id);

  if (!proposalId) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: "I don't have any availability waiting to confirm. Tell me your busy times anytime.",
      doctorId: doctor.id,
    });
    return;
  }

  const { error } = await supabase
    .from("availability_blocks")
    .update({ confirmed: true })
    .eq("doctor_id", doctor.id)
    .eq("proposal_id", proposalId);
  if (error) throw error;

  await sendWhatsApp({
    to: doctor.wa_number,
    text: "Saved 👍",
    doctorId: doctor.id,
  });
}

export async function handleEditAvailability(doctor: Doctor): Promise<void> {
  await sendWhatsApp({
    to: doctor.wa_number,
    text: "No problem — tell me again",
    doctorId: doctor.id,
  });
}

export async function handleAvailabilityUpdate(
  doctor: Doctor,
  text: string,
): Promise<void> {
  let parsed: Awaited<ReturnType<typeof parseAvailability>>;
  try {
    parsed = await parseAvailability(text, doctor.id);
  } catch (err) {
    // Only availability parse/validation failures are "unparseable message".
    // Classifier and other AI/system failures stay as generic errors.
    if (isStructuredAiGenerationError(err)) {
      throw new UnparseableAvailabilityError(err);
    }
    throw err;
  }

  if (parsed.needs_clarification) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: parsed.clarification_question ?? "Could you clarify the date and time?",
      doctorId: doctor.id,
    });
    return;
  }

  if (parsed.blocks.length === 0) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: "I didn't catch any busy times. Which days or hours are you unavailable?",
      doctorId: doctor.id,
    });
    return;
  }

  const proposalId = randomUUID();
  const supabase = createServiceClient();

  const { error } = await supabase.from("availability_blocks").insert(
    parsed.blocks.map((b) => ({
      doctor_id: doctor.id,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      kind: "blocked",
      source: "text",
      raw_text: text,
      proposal_id: proposalId,
      confirmed: false,
    })),
  );
  if (error) throw error;

  await sendWhatsApp({
    to: doctor.wa_number,
    text: `Got it — ${parsed.summary}. Correct?`,
    buttons: CONFIRM_BUTTONS,
    doctorId: doctor.id,
  });
}

export async function handleQuestion(doctor: Doctor, text: string): Promise<void> {
  await sendWhatsApp({
    to: doctor.wa_number,
    text: `Thanks for your message. To update availability, tell me when you're busy (e.g. "Thursday 2–3pm"). For cover offers, reply Accept or Pass. You said: "${text.slice(0, 120)}"`,
    doctorId: doctor.id,
  });
}

export async function handleCoverResponse(
  doctor: Doctor,
  text: string,
  interactiveReplyId: string | null,
): Promise<void> {
  const supabase = createServiceClient();
  const accept =
    interactiveReplyId === "accept_cover" ||
    /\b(yes|accept|confirmed|ok|okay|sure)\b/i.test(text);
  const decline =
    interactiveReplyId === "decline_cover" ||
    /\b(no|pass|decline|can't|cannot|unavailable)\b/i.test(text);

  const { data: offered } = await supabase
    .from("assignments")
    .select("*, requests(*)")
    .eq("doctor_id", doctor.id)
    .eq("status", "offered")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!offered) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: "I don't see an open cover offer for you right now.",
      doctorId: doctor.id,
    });
    return;
  }

  const requestId = offered.request_id as string;

  if (decline && !accept) {
    const { error } = await supabase
      .from("assignments")
      .update({ status: "declined" })
      .eq("id", offered.id);
    if (error) throw error;
    await sendWhatsApp({
      to: doctor.wa_number,
      text: "No problem — marked as passed.",
      doctorId: doctor.id,
    });
    return;
  }

  if (!accept) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: 'Reply "Accept" or "Pass" for the cover offer.',
      doctorId: doctor.id,
    });
    return;
  }

  const { data: claimed, error: claimError } = await supabase
    .from("requests")
    .update({ status: "assigned" })
    .eq("id", requestId)
    .eq("status", "open")
    .select("id")
    .maybeSingle();
  if (claimError) throw claimError;

  if (!claimed) {
    await sendWhatsApp({
      to: doctor.wa_number,
      text: "That slot's already filled",
      doctorId: doctor.id,
    });
    return;
  }

  const { error: confirmError } = await supabase
    .from("assignments")
    .update({ status: "confirmed" })
    .eq("id", offered.id);
  if (confirmError) throw confirmError;

  const rawReq = offered.requests as
    | { hospital: string; specialty: string; starts_at: string; duration_min: number }
    | { hospital: string; specialty: string; starts_at: string; duration_min: number }[];
  const req = Array.isArray(rawReq) ? rawReq[0] : rawReq;
  if (!req) return;

  await sendWhatsApp({
    to: doctor.wa_number,
    text: `Confirmed — ${req.hospital} ${req.specialty} on ${formatSast(req.starts_at)}.`,
    doctorId: doctor.id,
  });
}

export async function routeInbound(
  payload: InboundPayload,
  doctor: Doctor,
): Promise<void> {
  const replyId = payload.interactiveReplyId;

  if (replyId === "confirm_availability") {
    await handleConfirmAvailability(doctor);
    return;
  }
  if (replyId === "edit_availability") {
    await handleEditAvailability(doctor);
    return;
  }
  if (replyId === "accept_cover" || replyId === "decline_cover") {
    await handleCoverResponse(doctor, payload.text, replyId);
    return;
  }

  const supabase = createServiceClient();
  const { data: offered } = await supabase
    .from("assignments")
    .select("id")
    .eq("doctor_id", doctor.id)
    .eq("status", "offered")
    .limit(1);

  let intent: "availability_update" | "cover_response" | "question";
  if (offered && offered.length > 0) {
    intent = "cover_response";
  } else {
    intent = await classifyIntent(payload.text);
  }

  switch (intent) {
    case "availability_update":
      await handleAvailabilityUpdate(doctor, payload.text);
      break;
    case "cover_response":
      await handleCoverResponse(doctor, payload.text, replyId);
      break;
    default:
      await handleQuestion(doctor, payload.text);
  }
}
