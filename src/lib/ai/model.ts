import { ChatOpenAI } from "@langchain/openai";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

export function getThreatModelLLM(): BaseChatModel {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is required when demo mode is disabled.");
  return new ChatOpenAI({ apiKey, model: process.env.OPENAI_MODEL || "gpt-5-mini", temperature: 0, maxRetries: 2 });
}
