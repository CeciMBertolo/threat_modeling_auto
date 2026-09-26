import type { Client, InStatement } from "@libsql/client";
import type { SystemInput, ThreatModelReport } from "@/domain/threat-model/schemas";
export interface ThreatModelRepository {
  create(id: string, system: SystemInput): Promise<void>; markAnalyzing(id: string): Promise<void>;
  saveAnalysis(report: ThreatModelReport): Promise<void>; markCompleted(id: string): Promise<void>; markFailed(id: string): Promise<void>;
}
export class TursoThreatModelRepository implements ThreatModelRepository {
  constructor(private readonly client: Client) {}
  async create(id: string, system: SystemInput) { await this.client.execute({ sql: "INSERT INTO threat_models(id, name, input_json, status) VALUES (?, ?, ?, 'draft')", args: [id, system.name, JSON.stringify(system)] }); }
  async markAnalyzing(id: string) { await this.status(id, "analyzing"); }
  async saveAnalysis(report: ThreatModelReport) {
    const statements: InStatement[] = [
      { sql: "INSERT INTO analysis_runs(id, threat_model_id, score, posture, summary) VALUES (?, ?, ?, ?, ?)", args: [`run_${report.id}`, report.id, report.score, report.posture, report.summary] },
      ...report.findings.map((f) => ({ sql: "INSERT INTO findings(id, threat_model_id, category, severity, payload_json) VALUES (?, ?, ?, ?, ?)", args: [f.id, report.id, f.category, f.severity, JSON.stringify(f)] })),
    ];
    await this.client.batch(statements, "write");
  }
  async markCompleted(id: string) { await this.status(id, "completed"); }
  async markFailed(id: string) { await this.status(id, "failed"); }
  private async status(id: string, value: string) { await this.client.execute({ sql: "UPDATE threat_models SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", args: [value, id] }); }
}
