import type { Client, InStatement } from "@libsql/client";
import type { SystemInput, ThreatModelReport } from "@/domain/threat-model/schemas";
import type { AnalysisEconomics } from "@/lib/analytics/economics";
export type DashboardMetrics = {
  totalModels: number; totalThreats: number; estimatedAiCostUsd: number; estimatedImpactUsd: number;
  failed: Array<{ id: string; name: string; createdAt: string }>;
};
export interface ThreatModelRepository {
  create(id: string, system: SystemInput): Promise<void>; markAnalyzing(id: string): Promise<void>;
  saveAnalysis(report: ThreatModelReport, economics: AnalysisEconomics): Promise<void>; markCompleted(id: string): Promise<void>; markFailed(id: string): Promise<void>;
}
export class TursoThreatModelRepository implements ThreatModelRepository {
  constructor(private readonly client: Client) {}
  async create(id: string, system: SystemInput) { await this.client.execute({ sql: "INSERT INTO threat_models(id, name, input_json, status) VALUES (?, ?, ?, 'draft')", args: [id, system.name, JSON.stringify(system)] }); }
  async markAnalyzing(id: string) { await this.status(id, "analyzing"); }
  async saveAnalysis(report: ThreatModelReport, economics: AnalysisEconomics) {
    const statements: InStatement[] = [
      { sql: "INSERT INTO analysis_runs(id, threat_model_id, score, posture, summary, input_tokens, output_tokens, ai_cost_usd, estimated_impact_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", args: [`run_${report.id}`, report.id, report.score, report.posture, report.summary, economics.inputTokens, economics.outputTokens, economics.aiCostUsd, economics.estimatedImpactUsd] },
      ...report.findings.map((f, index) => ({ sql: "INSERT INTO findings(id, threat_model_id, category, severity, payload_json) VALUES (?, ?, ?, ?, ?)", args: [`${report.id}:${index + 1}`, report.id, f.category, f.severity, JSON.stringify(f)] })),
    ];
    await this.client.batch(statements, "write");
  }
  async markCompleted(id: string) { await this.status(id, "completed"); }
  async markFailed(id: string) { await this.status(id, "failed"); }
  async archiveFailed(id: string) {
    const result = await this.client.execute({ sql: "UPDATE threat_models SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'failed' AND archived_at IS NULL", args: [id] });
    return result.rowsAffected > 0;
  }
  async getDashboard(): Promise<DashboardMetrics> {
    const [models, threats, economics, failed] = await Promise.all([
      this.client.execute("SELECT COUNT(*) AS value FROM threat_models WHERE status = 'completed' AND archived_at IS NULL"),
      this.client.execute("SELECT COUNT(*) AS value FROM findings f JOIN threat_models t ON t.id = f.threat_model_id WHERE t.archived_at IS NULL"),
      this.client.execute("SELECT COALESCE(SUM(r.ai_cost_usd), 0) AS cost, COALESCE(SUM(r.estimated_impact_usd), 0) AS impact FROM analysis_runs r JOIN threat_models t ON t.id = r.threat_model_id WHERE t.archived_at IS NULL"),
      this.client.execute("SELECT id, name, created_at FROM threat_models WHERE status = 'failed' AND archived_at IS NULL ORDER BY created_at DESC LIMIT 10"),
    ]);
    return {
      totalModels: Number(models.rows[0]?.value ?? 0),
      totalThreats: Number(threats.rows[0]?.value ?? 0),
      estimatedAiCostUsd: Number(economics.rows[0]?.cost ?? 0),
      estimatedImpactUsd: Number(economics.rows[0]?.impact ?? 0),
      failed: failed.rows.map((row) => ({ id: String(row.id), name: String(row.name), createdAt: String(row.created_at) })),
    };
  }
  private async status(id: string, value: string) { await this.client.execute({ sql: "UPDATE threat_models SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [value, id] }); }
}
