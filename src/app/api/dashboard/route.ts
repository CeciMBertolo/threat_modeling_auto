import { NextResponse } from "next/server";
import { getTursoClient } from "@/lib/turso/client";
import { TursoThreatModelRepository } from "@/lib/turso/repository";

export const runtime = "nodejs";

export async function GET() {
  if (process.env.THREAT_MODEL_DEMO_MODE !== "false") {
    return NextResponse.json({ totalModels: 0, totalThreats: 0, estimatedAiCostUsd: 0, estimatedImpactUsd: 0, failed: [] });
  }
  try {
    return NextResponse.json(await new TursoThreatModelRepository(getTursoClient()).getDashboard());
  } catch (error) {
    console.error("Dashboard loading failed", error);
    return NextResponse.json({ error: "No fue posible cargar las métricas." }, { status: 500 });
  }
}
