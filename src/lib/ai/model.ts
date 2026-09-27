import { ChatOpenAI } from "@langchain/openai";
import { ChatGroq } from "@langchain/groq";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";

export function getThreatModelLLM(): BaseChatModel {
  const provider = process.env.THREAT_MODEL_PROVIDER ?? (process.env.GROQ_API_KEY ? "groq" : "openai");

  if (provider === "groq") {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) throw new Error("GROQ_API_KEY is required when Groq is selected.");
    return new ChatGroq({
      apiKey,
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      temperature: 0,
      maxRetries: 2,
      maxTokens: 1800,
      reasoningEffort: "low",
    });
  }

  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is required when OpenAI is selected.");
    return new ChatOpenAI({ apiKey, model: process.env.OPENAI_MODEL || "gpt-5-mini", temperature: 0, maxRetries: 2 });
  }

  throw new Error(`Unsupported THREAT_MODEL_PROVIDER: ${provider}`);
}
