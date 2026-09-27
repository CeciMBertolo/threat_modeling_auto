import { ThreatModelReportSchema, type SystemInput, type ThreatModelReport } from "@/domain/threat-model/schemas";
import type { RedTeamAgent } from "@/lib/ai/red-team"; import type { BlueTeamAgent } from "@/lib/ai/blue-team";
import { retrieveKnowledge } from "@/lib/knowledge/retriever"; import type { ThreatModelRepository } from "@/lib/turso/repository";
import { dedupeAndScore } from "@/lib/validation/threat-model";
import { estimateAnalysisEconomics } from "@/lib/analytics/economics";
export class ThreatModelOrchestrator {
  constructor(private readonly red: RedTeamAgent, private readonly blue: BlueTeamAgent, private readonly repository: ThreatModelRepository) {}
  async execute(system: SystemInput): Promise<ThreatModelReport> {
    const id = crypto.randomUUID(); await this.repository.create(id, system); await this.repository.markAnalyzing(id);
    try {
      const redTeam = await this.red.analyze({ system, knowledge: retrieveKnowledge(system) });
      const blueTeam = await this.blue.review({ system, redTeam }); const validated = dedupeAndScore(blueTeam);
      const report = ThreatModelReportSchema.parse({ id, createdAt: new Date().toISOString(), system, ...validated,
        summary: validated.findings.length === 0
          ? "No se validaron amenazas con evidencia suficiente en el RFC. El resultado no implica ausencia de riesgo: registre los vacíos de información y repita el análisis cuando exista mayor detalle técnico."
          : `Se identificaron ${validated.findings.length} rutas de amenaza. Priorice los controles sobre identidad, límites de confianza y datos ${system.dataClassification}.`, reviewNotes: blueTeam.reviewNotes });
      await this.repository.saveAnalysis(report, estimateAnalysisEconomics(system, report.findings)); await this.repository.markCompleted(id); return report;
    } catch (error) { await this.repository.markFailed(id); throw error; }
  }
}
