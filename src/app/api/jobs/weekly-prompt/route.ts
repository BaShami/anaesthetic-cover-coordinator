import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { sendWhatsApp } from "@/lib/make/outbound";
import { secretsEqual } from "@/lib/security/secrets";
import type { Doctor } from "@/lib/database.types";

const DEFAULT_PROMPT =
  process.env.WEEKLY_PROMPT_TEXT ??
  "Hi — please share your theatre availability for the coming week (voice or text). Reply with any days or times you are NOT available.";

export async function POST(request: Request) {
  const expected = process.env.JOB_SECRET;
  // Fail closed when JOB_SECRET is unset; constant-time compare when present.
  if (!secretsEqual(request.headers.get("x-job-secret"), expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceClient();
  const { data: doctors, error } = await supabase
    .from("doctors")
    .select("*")
    .eq("active", true);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let sent = 0;
  for (const doc of (doctors ?? []) as Doctor[]) {
    await sendWhatsApp({
      to: doc.wa_number,
      text: DEFAULT_PROMPT,
      doctorId: doc.id,
    });
    sent++;
  }

  return NextResponse.json({ sent });
}
