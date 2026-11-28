import {
  JSONParseError,
  NoObjectGeneratedError,
  TypeValidationError,
} from "ai";
import { routeInbound } from "@/lib/intents/handlers";
import {
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import { sendWhatsApp } from "@/lib/make/outbound";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

export const AVAILABILITY_PARSE_CLARIFICATION =
  "I couldn't read a clear date and time from that. Please resend with a clear date and time (e.g. Thursday 14:00–15:00).";

export const GENERIC_INBOUND_FAILURE_MESSAGE =
  "Sorry — I couldn't process that message. Please send it again in a moment.";

/** True when generateObject failed to produce a valid object (parse/validation). */
export function isStructuredAiGenerationError(error: unknown): boolean {
  return (
    NoObjectGeneratedError.isInstance(error) ||
    TypeValidationError.isInstance(error) ||
    JSONParseError.isInstance(error)
  );
}

export function inboundFailureReply(error: unknown): string {
  return isStructuredAiGenerationError(error)
    ? AVAILABILITY_PARSE_CLARIFICATION
    : GENERIC_INBOUND_FAILURE_MESSAGE;
}

/**
 * Runs routeInbound and ensures generateObject / validation failures are not silent:
 * mark the inbound message failed and reply asking for a clear date and time.
 */
export async function processInboundMessage(
  payload: InboundPayload,
  doctor: Doctor,
  messageRowId: string,
): Promise<void> {
  try {
    await routeInbound(payload, doctor);
    await markInboundProcessed(messageRowId);
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "inbound_processing_failed",
        waMessageId: payload.messageId,
        messageId: messageRowId,
        doctorId: doctor.id,
        from: payload.from,
        aiGenerationError: isStructuredAiGenerationError(err),
        error:
          err instanceof Error
            ? { name: err.name, message: err.message, stack: err.stack }
            : String(err),
      }),
    );

    try {
      await markInboundFailed(messageRowId, err);
    } catch (markErr) {
      console.error(
        JSON.stringify({
          event: "inbound_mark_failed_error",
          messageId: messageRowId,
          error: markErr instanceof Error ? markErr.message : String(markErr),
        }),
      );
    }

    try {
      await sendWhatsApp({
        to: doctor.wa_number,
        text: inboundFailureReply(err),
        doctorId: doctor.id,
      });
    } catch (notifyErr) {
      console.error(
        JSON.stringify({
          event: "inbound_failure_notify_failed",
          messageId: messageRowId,
          doctorId: doctor.id,
          error:
            notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
        }),
      );
    }
  }
}
