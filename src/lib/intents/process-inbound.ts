import { routeInbound } from "@/lib/intents/handlers";
import {
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import {
  isUnparseableAvailabilityError,
} from "@/lib/intents/inbound-errors";
import { sendWhatsApp } from "@/lib/make/outbound";
import { nextThursdayFridaySast, nowSast } from "@/lib/timezone";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";
import type { DateTime } from "luxon";

export {
  isStructuredAiGenerationError,
  isUnparseableAvailabilityError,
  UnparseableAvailabilityError,
} from "@/lib/intents/inbound-errors";

/**
 * Clarification copy with example dates from the next Thu/Fri in SAST
 * so weekday labels stay correct over time.
 */
export function availabilityParseClarification(
  from: DateTime = nowSast(),
): string {
  const { thursday, friday } = nextThursdayFridaySast(from);
  const thuLabel = thursday.toFormat("ccc d MMM");
  const friLabel = friday.toFormat("ccc d MMM");
  return `Sorry, I couldn't work out the dates in that message, so nothing was saved. Please resend the times you're NOT available, e.g. "Busy ${thuLabel} 07:00–13:00" or "Off all day ${friLabel}".`;
}

/** Coordinator contact shown in system-failure WhatsApp replies (`COORDINATOR_CONTACT`). */
export function coordinatorContact(): string {
  const configured = process.env.COORDINATOR_CONTACT?.trim();
  return configured || "the coordinator";
}

export function systemFailureReply(): string {
  return `Sorry, something went wrong on our side and your message wasn't saved. Please try again in 10 minutes. If it still fails, message ${coordinatorContact()}.`;
}

/**
 * Clarification copy only for unparseable availability messages.
 * Classifier / AI / infrastructure failures get the system-failure reply.
 */
export function inboundFailureReply(error: unknown): string {
  return isUnparseableAvailabilityError(error)
    ? availabilityParseClarification()
    : systemFailureReply();
}

/**
 * Runs routeInbound and ensures failures are not silent:
 * mark the inbound message failed and reply with the appropriate copy.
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
        unparseableAvailability: isUnparseableAvailabilityError(err),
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
