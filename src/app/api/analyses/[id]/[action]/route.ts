import { workerEnabled } from "@/server/deployment";
import { requireExecution } from "@/server/pipeline/execution";
import { dispatch } from "@/server/pipeline/dispatch";
import { z } from "zod";
import {
  ArchitectureSchema,
  ReviewSchema,
  ConfigSchema,
} from "@/shared/schemas";
import {
  requireAuth,
  sameOrigin,
  HttpError,
  currentUser,
} from "@/server/security/auth";
import { body, errorResponse } from "@/server/security/http";
import * as repo from "@/server/repositories/sqlite";
import { validateArchitecture } from "@/server/domain/rules";
import { retrieve } from "@/server/knowledge/retriever";
import { fingerprint } from "@/server/pipeline/runner";
import { boot, cancel } from "@/server/pipeline/worker";
import { replay } from "@/server/pipeline/replay";
import { markdown } from "@/server/domain/export";
import { serializeCsv, strideCsvTable } from "@/shared/stride-csv";
type Context = { params: Promise<{ id: string; action: string }> };
export async function POST(request: Request, context: Context) {
  try {
    await requireAuth();
    sameOrigin(request);
    if (workerEnabled()) await boot().initialized;
    const { id, action } = await context.params;
    if (["rerun", "confirm", "resume"].includes(action))
      await requireExecution();
    const a = await repo.get(id);
    if (!a) throw new HttpError(404, "Análisis inexistente.");
    if (action === "rerun") {
      if (
        !a.architecture ||
        a.architectureVersion < 1 ||
        ["queued", "running", "awaiting_confirmation"].includes(a.status)
      )
        throw new HttpError(
          409,
          "Se precisa una arquitectura confirmada y una ejecución detenida o completa.",
        );
      const copy = await replay(
        a,
        ConfigSchema.parse(await body(request, 1000)),
      );
      await dispatch(copy.id);
      return Response.json({ id: copy.id }, { status: 202 });
    }
    if (action === "confirm") {
      if (a.status !== "awaiting_confirmation")
        throw new HttpError(
          409,
          "La arquitectura ya fue confirmada o no está lista.",
        );
      const input = z
        .object({ architecture: ArchitectureSchema })
        .parse(await body(request, 100000));
      validateArchitecture(input.architecture, a.chunks);
      // Authored demo architecture has no model output to reuse across providers.
      if (a.demo && a.steps.length === 0 && a.architectureVersion === 0)
        a.fingerprint = fingerprint();
      else if (a.fingerprint !== fingerprint())
        throw new HttpError(
          409,
          "Cambió el modelo, prompts o corpus. Creá un nuevo análisis.",
        );
      a.architecture = input.architecture;
      a.title = input.architecture.system;
      a.architectureVersion++;
      a.knowledge = await retrieve(
        JSON.stringify(a.architecture) +
          " " +
          a.chunks.map((c) => c.text).join(" "),
      );
      a.phase = "analyze";
      a.status = "queued";
      await repo.save(a, "awaiting_confirmation");
      await dispatch(a.id);
      return Response.json({ ok: true }, { status: 202 });
    }
    if (action === "resume") {
      if (!["failed", "interrupted", "cancelled"].includes(a.status))
        throw new HttpError(409, "Esta ejecución no necesita reanudación.");
      if (a.fingerprint !== fingerprint())
        throw new HttpError(
          409,
          "Cambió el modelo, prompts o corpus. Creá un nuevo análisis.",
        );
      const previousStatus = a.status;
      a.status = "queued";
      a.error = null;
      await repo.save(a, previousStatus);
      await dispatch(a.id);
      return Response.json({ ok: true }, { status: 202 });
    }
    if (action === "cancel") {
      if (!(await cancel(id)))
        throw new HttpError(409, "La ejecución no está activa.");
      return Response.json({ ok: true });
    }
    if (action === "review") {
      if (a.status !== "completed")
        throw new HttpError(409, "Esperá a que termine el análisis.");
      const input = ReviewSchema.safeExtend({ threatId: z.string() }).parse(
        await body(request, 8000),
      );
      if (!a.threats.some((t) => t.id === input.threatId))
        throw new HttpError(404, "Hallazgo inexistente.");
      const reviewer = await currentUser();
      await repo.addReview(id, {
        reviewerId: reviewer?.id,
        reviewerUsername: reviewer?.username,
        ...input,
        evaluationMethod: input.evaluationMethod || "human",
        createdAt: new Date().toISOString(),
      });
      return Response.json({ ok: true });
    }
    throw new HttpError(404, "Operación inexistente.");
  } catch (e) {
    return errorResponse(e);
  }
}
export async function GET(request: Request, context: Context) {
  try {
    await requireAuth();
    const { id, action } = await context.params;
    if (action !== "export") throw new HttpError(404, "Operación inexistente.");
    const a = await repo.get(id);
    if (!a) throw new HttpError(404, "Análisis inexistente.");
    const format = new URL(request.url).searchParams.get("format");
    if (format === "csv")
      return new Response(serializeCsv(strideCsvTable(a)), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="tm-${id}-stride.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    const json = format === "json";
    return new Response(json ? JSON.stringify(a, null, 2) : markdown(a), {
      headers: {
        "Content-Type": json
          ? "application/json; charset=utf-8"
          : "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="tm-${id}.${json ? "json" : "md"}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
