import { beforeEach, describe, expect, it, vi } from "vitest";
import { NoObjectGeneratedError, TypeValidationError } from "ai";
import type { Doctor } from "@/lib/database.types";
import type { InboundPayload } from "@/lib/intents/inbound-schema";

vi.mock("@/lib/intents/handlers", () => ({
  routeInbound: vi.fn(),
}));

vi.mock("@/lib/intents/dedupe-inbound", () => ({
  markInboundFailed: vi.fn(),
  markInboundProcessed: vi.fn(),
}));

vi.mock("@/lib/make/outbound", () => ({
  sendWhatsApp: vi.fn(),
}));

import { routeInbound } from "@/lib/intents/handlers";
import {
  markInboundFailed,
  markInboundProcessed,
} from "@/lib/intents/dedupe-inbound";
import { sendWhatsApp } from "@/lib/make/outbound";
import {
  AVAILABILITY_PARSE_CLARIFICATION,
  GENERIC_INBOUND_FAILURE_MESSAGE,
  inboundFailureReply,
  isStructuredAiGenerationError,
  processInboundMessage,
} from "@/lib/intents/process-inbound";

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
  messageId: "wamid.test",
  type: "text",
  text: "Busy sometime Thursday",
  interactiveReplyId: null,
  timestamp: "2026-11-28T08:00:00Z",
};

describe("processInboundMessage AI generation failures", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("detects NoObjectGeneratedError and TypeValidationError", () => {
    const noObject = new NoObjectGeneratedError({
      message: "No object generated",
      text: "{bad",
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock",
        headers: undefined,
      },
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      },
      finishReason: "stop",
    });
    const typeErr = new TypeValidationError({
      value: { starts_at: "nope" },
      cause: new Error("invalid"),
    });

    expect(isStructuredAiGenerationError(noObject)).toBe(true);
    expect(isStructuredAiGenerationError(typeErr)).toBe(true);
    expect(isStructuredAiGenerationError(new Error("boom"))).toBe(false);
    expect(inboundFailureReply(noObject)).toBe(AVAILABILITY_PARSE_CLARIFICATION);
    expect(inboundFailureReply(typeErr)).toBe(AVAILABILITY_PARSE_CLARIFICATION);
    expect(inboundFailureReply(new Error("boom"))).toBe(
      GENERIC_INBOUND_FAILURE_MESSAGE,
    );
  });

  it("marks failed and asks doctor to resend clear date/time when generateObject path throws NoObjectGeneratedError", async () => {
    const err = new NoObjectGeneratedError({
      message: "No object generated.",
      text: '{"blocks":[{"starts_at":"not-iso"}]}',
      response: {
        id: "resp",
        timestamp: new Date(),
        modelId: "mock-model",
        headers: undefined,
      },
      usage: {
        inputTokens: 10,
        outputTokens: 5,
        totalTokens: 15,
      },
      finishReason: "stop",
    });
    vi.mocked(routeInbound).mockRejectedValue(err);

    await processInboundMessage(payload, doctor, "msg-row-1");

    expect(markInboundProcessed).not.toHaveBeenCalled();
    expect(markInboundFailed).toHaveBeenCalledWith("msg-row-1", err);
    expect(sendWhatsApp).toHaveBeenCalledWith({
      to: doctor.wa_number,
      text: AVAILABILITY_PARSE_CLARIFICATION,
      doctorId: doctor.id,
    });
  });

  it("marks failed with date/time clarification on TypeValidationError from mocked model output", async () => {
    const err = new TypeValidationError({
      value: { starts_at: "Thursday afternoon" },
      cause: new Error("Invalid ISO datetime"),
    });
    vi.mocked(routeInbound).mockRejectedValue(err);

    await processInboundMessage(payload, doctor, "msg-row-2");

    expect(markInboundFailed).toHaveBeenCalledWith("msg-row-2", err);
    expect(sendWhatsApp).toHaveBeenCalledWith(
      expect.objectContaining({
        text: AVAILABILITY_PARSE_CLARIFICATION,
      }),
    );
  });

  it("marks processed when routeInbound succeeds", async () => {
    vi.mocked(routeInbound).mockResolvedValue(undefined);

    await processInboundMessage(payload, doctor, "msg-row-ok");

    expect(markInboundProcessed).toHaveBeenCalledWith("msg-row-ok");
    expect(markInboundFailed).not.toHaveBeenCalled();
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });
});
