import { requireAuth, currentUser, sameOrigin } from "@/server/security/auth";
import { body, errorResponse } from "@/server/security/http";
import { readMetrics, saveBaseline } from "@/server/repositories/metrics";
import { BaselineSchema } from "@/shared/metrics";
export async function GET() {
  try {
    await requireAuth();
    return Response.json(await readMetrics(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function PUT(request: Request) {
  try {
    await requireAuth();
    sameOrigin(request);
    const baseline = BaselineSchema.parse(await body(request, 3000));
    await saveBaseline(baseline, (await currentUser())!.id);
    return Response.json(await readMetrics(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
