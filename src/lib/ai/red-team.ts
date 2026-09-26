import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { RedTeamResultSchema, type RedTeamResult, type SystemInput } from "@/domain/threat-model/schemas";
import type { KnowledgeItem } from "@/lib/knowledge/retriever";

export interface RedTeamAgent { analyze(input: { system: SystemInput; knowledge: KnowledgeItem[] }): Promise<RedTeamResult> }
export class LangChainRedTeamAgent implements RedTeamAgent {
  constructor(private readonly model: BaseChatModel) {}
  async analyze(input: { system: SystemInput; knowledge: KnowledgeItem[] }): Promise<RedTeamResult> {
    const structured = this.model.withStructuredOutput(RedTeamResultSchema, { name: "red_team_analysis" });
    const result = await structured.invoke([
      new SystemMessage("Actúa como Red Team. Identifica amenazas STRIDE concretas. No inventes componentes. Devuelve solo la salida estructurada solicitada."),
      new HumanMessage(JSON.stringify(input)),
    ]);
    return RedTeamResultSchema.parse(result);
  }
}
