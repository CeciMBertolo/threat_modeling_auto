import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { BlueTeamResultSchema, type BlueTeamResult, type RedTeamResult, type SystemInput } from "@/domain/threat-model/schemas";

export interface BlueTeamAgent { review(input: { system: SystemInput; redTeam: RedTeamResult }): Promise<BlueTeamResult> }
export class LangChainBlueTeamAgent implements BlueTeamAgent {
  constructor(private readonly model: BaseChatModel) {}
  async review(input: { system: SystemInput; redTeam: RedTeamResult }): Promise<BlueTeamResult> {
    const structured = this.model.withStructuredOutput(BlueTeamResultSchema, { name: "blue_team_review" });
    const result = await structured.invoke([
      new SystemMessage("Actúa como Blue Team. Revisa cada hallazgo, propone mitigaciones verificables y estima riesgo residual. Conserva los IDs."),
      new HumanMessage(JSON.stringify(input)),
    ]);
    return BlueTeamResultSchema.parse(result);
  }
}
