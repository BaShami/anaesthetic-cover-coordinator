import { after, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { inboundPayloadSchema } from "@/lib/intents/inbound-schema";
import {
  logInboundAndDedupe,
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import { routeInbound } from "@/lib/intents/handlers";
import { sendWhatsApp } from "@/lib/make/outbound";
import { secretsEqual } from "@/lib/security/secrets";
import type { Doctor } from "@/lib/database.types";

/** Shared secret Make/WhatsApp must send as `x-inbound-secret`. Fail closed if unset. */
function authorizeInbound(request: Request): boolean {
  const expected = process.env.INBOUND_WEBHOOK_SECRET;
  if (!expected) {
    return false;
  }
  return secretsEqual(request.headers.get("x-inbound-secret"), expected);
}

export async function POST(request: Request) {
  if (!authorizeInbound(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = inboundPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const payload = parsed.data;
  const supabase = createServiceClient();

  const { data: doctorRow } = await supabase
    .from("doctors")
    .select("*")
    .eq("wa_number", payload.from)
    .maybeSingle();

  const doctor = (doctorRow as Doctor | null) ?? null;

  const dedupe = await logInboundAndDedupe(payload, doctor);
  if (dedupe.status === "duplicate") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  if (!doctor) {
    await markInboundProcessed(dedupe.messageId);
    return NextResponse.json({ ok: true, unknownDoctor: true });
  }

  const messageRowId = dedupe.messageId;

  after(async () => {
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
            error:
              markErr instanceof Error ? markErr.message : String(markErr),
          }),
        );
      }

      try {
        await sendWhatsApp({
          to: doctor.wa_number,
          text: "Sorry — I couldn't process that message. Please send it again in a moment.",
          doctorId: doctor.id,
        });
      } catch (notifyErr) {
        console.error(
          JSON.stringify({
            event: "inbound_failure_notify_failed",
            messageId: messageRowId,
            doctorId: doctor.id,
            error:
              notifyErr instanceof Error
                ? notifyErr.message
                : String(notifyErr),
          }),
        );
      }
    }
  });

  return NextResponse.json({ ok: true });
}
