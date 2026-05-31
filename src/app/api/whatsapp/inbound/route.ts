import { after, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { inboundPayloadSchema } from "@/lib/intents/inbound-schema";
import { logInboundAndDedupe } from "@/lib/intents/dedupe-inbound";
import { routeInbound } from "@/lib/intents/handlers";
import type { Doctor } from "@/lib/database.types";

export async function POST(request: Request) {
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
    return NextResponse.json({ ok: true, unknownDoctor: true });
  }

  after(async () => {
    try {
      await routeInbound(payload, doctor);
    } catch (err) {
      console.error("Inbound processing failed", err);
    }
  });

  return NextResponse.json({ ok: true });
}
