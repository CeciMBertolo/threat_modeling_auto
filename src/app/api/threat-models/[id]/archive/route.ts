import { NextResponse } from "next/server";
import { getTursoClient } from "@/lib/turso/client";
import { TursoThreatModelRepository } from "@/lib/turso/repository";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    const archived = await new TursoThreatModelRepository(getTursoClient()).archiveFailed(id);
    return archived ? NextResponse.json({ archived: true }) : NextResponse.json({ error: "El análisis no existe, no falló o ya fue archivado." }, { status: 404 });
  } catch (error) {
    console.error("Archiving failed", error);
    return NextResponse.json({ error: "No fue posible archivar el análisis." }, { status: 500 });
  }
}
