import api from "@/knowledge/owasp/api-2023.json";
import mobile from "@/knowledge/owasp/mobile-2024.json";
import genai from "@/knowledge/owasp/genai-2025.json";
import type { SystemInput } from "@/domain/threat-model/schemas";

export type KnowledgeItem = { id: string; category: string; title: string; signals: string[]; guidance: string };
const knowledge = [...api, ...mobile, ...genai] as KnowledgeItem[];
export function retrieveKnowledge(input: SystemInput): KnowledgeItem[] {
  const corpus = `${input.surface} ${input.description} ${input.components} ${input.authentication} ${input.dataClassification} ${input.rfc.content}`.toLowerCase();
  const ranked = knowledge.map((item) => ({ item, score: item.signals.filter((signal) => corpus.includes(signal)).length }))
    .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));
  const matches = ranked.filter(({ score }) => score > 0).slice(0, 5).map(({ item }) => item);
  return matches.length ? matches : knowledge.slice(0, 3);
}
