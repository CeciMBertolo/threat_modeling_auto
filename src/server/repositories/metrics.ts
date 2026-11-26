import { z } from "zod";
import { db } from "./sqlite";
import {
  BaselineSchema,
  DEFAULT_BASELINE,
  aggregateMetrics,
  type Baseline,
  type MetricAnalysis,
  type MetricReview,
  type MetricStep,
} from "../../shared/metrics";
const Usage = z.object({
  inputTokens: z.number().int().nonnegative().nullish(),
  outputTokens: z.number().int().nonnegative().nullish(),
  provider: z.string(),
  model: z.string(),
});
export async function readMetrics() {
  const c = await db();
  const [a, s, r, settings] = await c.batch(
    [
      "SELECT id,title,status,created_at,json_extract(payload,'$.documentHash') AS document_hash,json_extract(payload,'$.config.strategy') AS strategy,json_extract(payload,'$.threats') AS threats FROM analyses",
      "SELECT analysis_id,name,status,duration_ms,usage FROM steps",
      "SELECT analysis_id,threat_id,payload FROM reviews ORDER BY id",
      "SELECT payload,updated_at FROM metrics_settings WHERE id='default'",
    ],
    "read",
  );
  const analyses: MetricAnalysis[] = a.rows.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    status: String(row.status),
    documentHash: String(row.document_hash || row.id),
    strategy: String(row.strategy),
    createdAt: String(row.created_at),
    threatIds: z
      .array(z.object({ id: z.string() }))
      .parse(JSON.parse(String(row.threats || "[]")))
      .map((t) => t.id),
  }));
  const steps: MetricStep[] = s.rows.map((row) => {
    const parsed = Usage.safeParse(
      row.usage ? JSON.parse(String(row.usage)) : null,
    );
    const u = parsed.success ? parsed.data : null;
    return {
      analysisId: String(row.analysis_id),
      name: String(row.name),
      status: String(row.status),
      durationMs: Math.max(0, Number(row.duration_ms)),
      inputTokens: u?.inputTokens ?? null,
      outputTokens: u?.outputTokens ?? null,
      provider: u?.provider || "Sin informar",
      model: u?.model || "Sin informar",
    };
  });
  const reviews: MetricReview[] = r.rows.map((row) => ({
    analysisId: String(row.analysis_id),
    threatId: String(row.threat_id),
    ...z
      .object({
        decision: z.string(),
        classification: z.string().optional(),
        evaluationMethod: z.string().optional(),
      })
      .parse(JSON.parse(String(row.payload))),
  }));
  const baseline = settings.rows[0]
    ? BaselineSchema.parse(JSON.parse(String(settings.rows[0].payload)))
    : DEFAULT_BASELINE;
  return {
    ...aggregateMetrics(analyses, steps, reviews, baseline),
    baselineUpdatedAt: settings.rows[0]?.updated_at
      ? String(settings.rows[0].updated_at)
      : null,
  };
}
export async function saveBaseline(baseline: Baseline, userId: string) {
  await (
    await db()
  ).execute({
    sql: "INSERT INTO metrics_settings VALUES ('default',?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_by=excluded.updated_by,updated_at=excluded.updated_at",
    args: [
      JSON.stringify(BaselineSchema.parse(baseline)),
      userId,
      new Date().toISOString(),
    ],
  });
}
