import { beforeEach, describe, expect, it, vi } from "vitest";
import { NoObjectGeneratedError } from "ai";
import type { Doctor } from "@/lib/database.types";

const generateObject = vi.fn();

vi.mock("ai", async () => {
  const actual = await vi.importActual<typeof import("ai")>("ai");
  return {
    ...actual,
    generateObject: (...args: unknown[]) => generateObject(...args),
  };
});

vi.mock("@/lib/ai/provider", () => ({
  getModel: () => "mock-model",
}));

function thenableResult(data: unknown = []) {
  const result = { data, error: null };
  const chain: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(chain, {
    get(_target, prop) {
      if (prop === "then") {
        return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          Promise.resolve(result).then(resolve, reject);
      }
      return () => proxy;
    },
  });
  return proxy;
}

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => thenableResult([]),
      insert: () => thenableResult(null),
      update: () => thenableResult(null),
    }),
  }),
}));

vi.mock("@/lib/make/outbound", () => ({
  sendWhatsApp: vi.fn(),
}));

vi.mock("@/lib/intents/dedupe-inbound", () => ({
  markInboundFailed: vi.fn(),
  markInboundProcessed: vi.fn(),
}));

import { sendWhatsApp } from "@/lib/make/outbound";
import { markInboundFailed } from "@/lib/intents/dedupe-inbound";
import {
  AVAILABILITY_PARSE_CLARIFICATION,
  processInboundMessage,
} from "@/lib/intents/process-inbound";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

const doctor: Doctor = {
  id: "doc-1",
  full_name: "Dr Test",
  wa_number: "+27821000001",
  rate_pct: 100,
  home_hospitals: [],
  active: true,
  created_at: "2026-01-01T00:00:00Z",
};

const payload: InboundPayload = {
  from: "+27821000001",
  messageId: "wamid.model-fail",
  type: "text",
  text: "Busy Thursday-ish",
  interactiveReplyId: null,
  timestamp: "2026-11-28T08:00:00Z",
};

describe("mocked generateObject failure through inbound processing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("when generateObject throws NoObjectGeneratedError, marks failed and asks for clear date/time", async () => {
    const err = new NoObjectGeneratedError({
      message: "No object generated.",
      text: '{"blocks":[{"starts_at":"Thursday"}]}',
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock-model",
        headers: undefined,
      },
      usage: {
        inputTokens: 8,
        outputTokens: 4,
        totalTokens: 12,
      },
      finishReason: "stop",
    });

    // First call: classifyIntent → availability_update
    // Second call: parseAvailability → throw (invalid / unparseable model JSON)
    generateObject
      .mockResolvedValueOnce({
        object: { intent: "availability_update" },
      })
      .mockRejectedValueOnce(err);

    await processInboundMessage(payload, doctor, "msg-model-fail");

    expect(generateObject).toHaveBeenCalledTimes(2);
    expect(markInboundFailed).toHaveBeenCalledWith("msg-model-fail", err);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: AVAILABILITY_PARSE_CLARIFICATION,
      doctorId: doctor.id,
    });
  });
});
