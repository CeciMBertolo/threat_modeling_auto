import { requireAuth } from "@/server/security/auth";
import { workerStatus } from "@/server/repositories/sqlite";
import { errorResponse } from "@/server/security/http";
import {
  analysisEnabled,
  workflowEnabled,
  modelConfigured,
} from "@/server/deployment";
export async function GET() {
  try {
    await requireAuth();
    const worker = await workerStatus();
    return Response.json(
      {
        ...worker,
        available:
          analysisEnabled() &&
          modelConfigured() &&
          (workflowEnabled() || worker.available),
        mode: workflowEnabled() ? "workflow" : "persistent",
        analysisEnabled: analysisEnabled(),
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
