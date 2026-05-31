import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";

export function getModel() {
  const provider = process.env.AI_PROVIDER ?? "openai";
  if (provider === "anthropic") {
    return anthropic("claude-3-5-haiku-latest");
  }
  return openai("gpt-4o-mini");
}
