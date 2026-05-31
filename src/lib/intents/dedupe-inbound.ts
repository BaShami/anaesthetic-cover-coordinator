import { createServiceClient } from "@/lib/supabase/service";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

export type DedupeResult =
  | { status: "duplicate" }
  | { status: "ok"; doctor: Doctor | null };

export async function logInboundAndDedupe(
  payload: InboundPayload,
  doctor: Doctor | null,
): Promise<DedupeResult> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from("messages")
    .insert({
      doctor_id: doctor?.id ?? null,
      direction: "in",
      msg_type: payload.type,
      body: payload.text,
      wa_message_id: payload.messageId,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return { status: "duplicate" };
    }
    throw error;
  }

  if (!data) {
    return { status: "duplicate" };
  }

  return { status: "ok", doctor };
}
