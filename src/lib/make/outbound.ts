import { createServiceClient } from "@/lib/supabase/service";

export type WhatsAppButton = { id: string; label: string };

export type SendWhatsAppParams = {
  to: string;
  text: string;
  buttons?: WhatsAppButton[];
  templateName?: string | null;
  doctorId?: string | null;
};

export async function sendWhatsApp(params: SendWhatsAppParams): Promise<void> {
  const webhookUrl = process.env.MAKE_OUTBOUND_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn("MAKE_OUTBOUND_WEBHOOK_URL not set; skipping outbound send");
  } else {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: params.to,
        text: params.text,
        buttons: params.buttons ?? null,
        templateName: params.templateName ?? null,
      }),
    });
    if (!res.ok) {
      console.error("Make outbound failed", res.status, await res.text());
    }
  }

  const supabase = createServiceClient();
  await supabase.from("messages").insert({
    doctor_id: params.doctorId ?? null,
    direction: "out",
    msg_type: params.templateName ? "template" : "text",
    body: params.text,
    wa_message_id: null,
  });
}
