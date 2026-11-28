import { after, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { inboundPayloadSchema } from "@/lib/intents/inbound-schema";
import {
  logInboundAndDedupe,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import { processInboundMessage } from "@/lib/intents/process-inbound";
import { secretsEqual, trimmedEnvSecret } from "@/lib/security/secrets";
import type { Doctor } from "@/lib/database.types";

/** Shared secret Make/WhatsApp must send as `x-inbound-secret`. Fail closed if unset. */
function authorizeInbound(request: Request): boolean {
  const expected = trimmedEnvSecret("INBOUND_WEBHOOK_SECRET");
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
    await processInboundMessage(payload, doctor, messageRowId);
  });

  return NextResponse.json({ ok: true });
}
