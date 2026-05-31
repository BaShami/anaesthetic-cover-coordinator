import { generateObject } from "ai";
import { z } from "zod";
import { getModel } from "@/lib/ai/provider";

const intentSchema = z.object({
  intent: z.enum(["availability_update", "cover_response", "question"]),
});

export type InboundIntent = z.infer<typeof intentSchema>["intent"];

export async function classifyIntent(text: string): Promise<InboundIntent> {
  const { object } = await generateObject({
    model: getModel(),
    schema: intentSchema,
    prompt: `Classify this WhatsApp message from an anaesthetist:
- availability_update: stating when they are busy/unavailable or changing availability
- cover_response: accepting or declining a theatre cover offer
- question: general question

Message: "${text}"`,
  });
  return object.intent;
}
