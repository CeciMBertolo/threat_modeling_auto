import { NextResponse } from "next/server"; import { ZodError } from "zod";
import { SystemModelService } from "@/services/system-model.service"; import { createDemoReport } from "@/services/demo.service";
import { getThreatModelLLM } from "@/lib/ai/model"; import { LangChainRedTeamAgent } from "@/lib/ai/red-team"; import { LangChainBlueTeamAgent } from "@/lib/ai/blue-team";
import { getTursoClient } from "@/lib/turso/client"; import { TursoThreatModelRepository } from "@/lib/turso/repository"; import { ThreatModelOrchestrator } from "@/services/threat-model-orchestrator";
import { parseRfcFile, RfcValidationError } from "@/lib/rfc/parse-rfc";
import { validateRfcSecurity } from "@/lib/rfc/security";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const rfcFile = formData.get("rfc");
    if (!(rfcFile instanceof File)) {
      return NextResponse.json({ error: "Adjuntá un RFC en PDF o Markdown para iniciar el análisis." }, { status: 400 });
    }
    const rfc = await parseRfcFile(rfcFile);
    validateRfcSecurity(rfc);
    const system = new SystemModelService().fromRfc(rfc);
    if (process.env.THREAT_MODEL_DEMO_MODE !== "false") return NextResponse.json(createDemoReport(system));
    const model = getThreatModelLLM(); const repository = new TursoThreatModelRepository(getTursoClient());
    const report = await new ThreatModelOrchestrator(new LangChainRedTeamAgent(model), new LangChainBlueTeamAgent(model), repository).execute(system);
    return NextResponse.json(report);
  } catch (error) {
    if (error instanceof RfcValidationError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof ZodError) return NextResponse.json({ error: "No se pudo derivar el contexto del sistema desde el RFC.", details: error.issues }, { status: 400 });
    console.error("Threat model execution failed", error); return NextResponse.json({ error: "No fue posible completar el análisis." }, { status: 500 });
  }
}
