import { requireAuth } from "@/server/security/auth";
import { db, workerStatus } from "@/server/repositories/sqlite";
import { errorResponse } from "@/server/security/http";
import type { Analysis } from "@/shared/schemas";
import {
  analysisEnabled,
  workflowEnabled,
  modelConfigured,
} from "@/server/deployment";
export async function GET() {
  try {
    await requireAuth();
    const c = await db();
    const [analyses, stats, worker] = await Promise.all([
      c.execute(
        "SELECT id,title,status,payload FROM analyses ORDER BY created_at DESC LIMIT 50",
      ),
      c.execute(
        "SELECT analysis_id,COUNT(*) AS attempts,SUM(duration_ms) AS duration_ms,SUM(COALESCE(json_extract(usage,'$.inputTokens'),0)+COALESCE(json_extract(usage,'$.outputTokens'),0)) AS known_tokens,SUM(CASE WHEN usage IS NULL OR json_extract(usage,'$.inputTokens') IS NULL OR json_extract(usage,'$.outputTokens') IS NULL THEN 1 ELSE 0 END) AS unknown_usage FROM steps WHERE analysis_id IN (SELECT id FROM analyses ORDER BY created_at DESC LIMIT 50) GROUP BY analysis_id",
      ),
      workerStatus(),
    ]);
    const experiments = analyses.rows.map((row) => {
      const a = JSON.parse(String(row.payload)) as Analysis;
      const s = stats.rows.find((s) => s.analysis_id === row.id);
      return {
        id: String(row.id),
        title: String(row.title),
        status: String(row.status),
        business: a.demo?.business || null,
        strategy: a.config.strategy,
        attempts: Number(s?.attempts || 0),
        durationMs: Number(s?.duration_ms || 0),
        knownTokens: Number(s?.known_tokens || 0),
        unknownUsage: Number(s?.unknown_usage || 0),
      };
    });
    return Response.json(
      {
        experiments,
        worker: {
          ...worker,
          available:
            analysisEnabled() &&
            modelConfigured() &&
            (workflowEnabled() || worker.available),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
