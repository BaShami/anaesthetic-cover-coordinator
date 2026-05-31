import { z } from "zod";

export const inboundPayloadSchema = z.object({
  from: z.string(),
  messageId: z.string(),
  type: z.string(),
  text: z.string(),
  interactiveReplyId: z.string().nullable(),
  timestamp: z.string(),
});

export type InboundPayload = z.infer<typeof inboundPayloadSchema>;
