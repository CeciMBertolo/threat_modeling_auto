import { requireAuth } from "@/server/security/auth";
import { workerStatus } from "@/server/repositories/sqlite";
import { errorResponse } from "@/server/security/http";
import { analysisEnabled } from "@/server/deployment";
export async function GET() {
  try {
    await requireAuth();
    const worker = await workerStatus();
    return Response.json(
      {
        ...worker,
        available: analysisEnabled() && worker.available,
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
