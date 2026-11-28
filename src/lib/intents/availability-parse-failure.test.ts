import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

function thenableResult(data: unknown = [], error: unknown = null) {
  const result = { data, error };
  const chain: Record<string, unknown> = {};
  const proxy: unknown = new Proxy(chain, {
    get(_target, prop) {
      if (prop === "then") {
        return (
          resolve: (v: unknown) => unknown,
          reject?: (e: unknown) => unknown,
        ) => Promise.resolve(result).then(resolve, reject);
      }
      return () => proxy;
    },
  });
  return proxy;
}

const insertResult = vi.fn(() => thenableResult(null));

vi.mock("@/lib/supabase/service", () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => thenableResult([]),
      insert: () => insertResult(),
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
  availabilityParseClarification,
  processInboundMessage,
  systemFailureReply,
  UnparseableAvailabilityError,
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
    insertResult.mockImplementation(() => thenableResult(null));
    process.env.COORDINATOR_CONTACT = "the rota desk";
  });

  afterEach(() => {
    delete process.env.COORDINATOR_CONTACT;
  });

  it("when availability parse throws NoObjectGeneratedError, marks failed and sends clarification copy", async () => {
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

    generateObject
      .mockResolvedValueOnce({
        object: { intent: "availability_update" },
      })
      .mockRejectedValueOnce(err);

    await processInboundMessage(payload, doctor, "msg-model-fail");

    expect(generateObject).toHaveBeenCalledTimes(2);
    expect(markInboundFailed).toHaveBeenCalledWith(
      "msg-model-fail",
      expect.any(UnparseableAvailabilityError),
    );
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: availabilityParseClarification(),
      doctorId: doctor.id,
    });
  });

  it("when classifier throws NoObjectGeneratedError, sends system-failure copy (not clarification)", async () => {
    const err = new NoObjectGeneratedError({
      message: "Classifier failed",
      text: "bad",
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock-model",
        headers: undefined,
      },
      usage: {
        inputTokens: 1,
        outputTokens: 0,
        totalTokens: 1,
      },
      finishReason: "error",
    });

    generateObject.mockRejectedValueOnce(err);

    await processInboundMessage(payload, doctor, "msg-classify-fail");

    expect(generateObject).toHaveBeenCalledTimes(1);
    expect(markInboundFailed).toHaveBeenCalledWith("msg-classify-fail", err);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: systemFailureReply(),
      doctorId: doctor.id,
    });
    const text = vi.mocked(sendWhatsApp).mock.calls[0][0].text;
    expect(text).toContain("the rota desk");
    expect(text).not.toBe(availabilityParseClarification());
  });

  it("when availability_blocks insert fails, does not send Got it and uses system-failure path", async () => {
    const dbError = { message: "insert failed", code: "42501" };
    insertResult.mockImplementation(() => thenableResult(null, dbError));

    generateObject
      .mockResolvedValueOnce({
        object: { intent: "availability_update" },
      })
      .mockResolvedValueOnce({
        object: {
          blocks: [
            {
              starts_at: "2026-12-03T05:00:00Z",
              ends_at: "2026-12-03T11:00:00Z",
            },
          ],
          summary: "Busy Thu morning",
          needs_clarification: false,
        },
      });

    await processInboundMessage(payload, doctor, "msg-insert-fail");

    expect(markInboundFailed).toHaveBeenCalledWith("msg-insert-fail", dbError);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: systemFailureReply(),
      doctorId: doctor.id,
    });
    const texts = vi.mocked(sendWhatsApp).mock.calls.map((c) => c[0].text);
    expect(texts.some((t) => t.includes("Got it"))).toBe(false);
  });
});
