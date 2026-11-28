import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";

/** Claude Haiku 3.5 (`claude-3-5-haiku-latest`) is retired; default to current Haiku. */
const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";

export function getModel() {
  const provider = process.env.AI_PROVIDER ?? "openai";
  if (provider === "anthropic") {
    const modelId = process.env.ANTHROPIC_MODEL ?? DEFAULT_ANTHROPIC_MODEL;
    return anthropic(modelId);
  }
  const modelId = process.env.OPENAI_MODEL ?? DEFAULT_OPENAI_MODEL;
  return openai(modelId);
}
