import { createServiceClient } from "@/lib/supabase/service";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

export type DedupeResult =
  | { status: "duplicate" }
  | { status: "ok"; doctor: Doctor | null; messageId: string };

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
      processing_status: "received",
      processing_error: null,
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

  return { status: "ok", doctor, messageId: data.id as string };
}

export async function markInboundProcessed(messageId: string): Promise<void> {
  const supabase = createServiceClient();
  const { error } = await supabase
    .from("messages")
    .update({ processing_status: "processed", processing_error: null })
    .eq("id", messageId);
  if (error) throw error;
}

export async function markInboundFailed(
  messageId: string,
  error: unknown,
): Promise<void> {
  const supabase = createServiceClient();
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown inbound processing error";

  const { error: updateError } = await supabase
    .from("messages")
    .update({
      processing_status: "failed",
      processing_error: message.slice(0, 2000),
    })
    .eq("id", messageId);
  if (updateError) throw updateError;
}
