import { logout, sameOrigin } from "@/server/security/auth";
import { errorResponse } from "@/server/security/http";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    await logout();
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
