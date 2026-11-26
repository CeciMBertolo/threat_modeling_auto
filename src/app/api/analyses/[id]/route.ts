import { requireAuth, sameOrigin, HttpError } from "@/server/security/auth";
import { errorResponse } from "@/server/security/http";
import { db, get } from "@/server/repositories/sqlite";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  try {
    await requireAuth();
    const a = await get((await context.params).id);
    if (!a) throw new HttpError(404, "Análisis inexistente.");
    return Response.json(a);
  } catch (e) {
    return errorResponse(e);
  }
}
export async function DELETE(request: Request, context: Context) {
  try {
    await requireAuth();
    sameOrigin(request);
    const id = (await context.params).id;
    const c = await db();
    const result = await c.execute({
      sql: "DELETE FROM analyses WHERE id=? AND status NOT IN ('running','queued')",
      args: [id],
    });
    if (!result.rowsAffected)
      throw new HttpError(409, "Cancelá la ejecución antes de eliminarla.");
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
