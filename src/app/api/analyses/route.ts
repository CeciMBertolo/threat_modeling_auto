import { workerEnabled } from "@/server/deployment";
import { requireExecution } from "@/server/pipeline/execution";
import { dispatch } from "@/server/pipeline/dispatch";
import { z } from "zod";
import { requireAuth, sameOrigin, HttpError } from "@/server/security/auth";
import { body, errorResponse } from "@/server/security/http";
import { ConfigSchema, type Analysis } from "@/shared/schemas";
import * as repo from "@/server/repositories/sqlite";
import { hash, chunkDocument } from "@/server/domain/rules";
import { fingerprint } from "@/server/pipeline/runner";
import { boot } from "@/server/pipeline/worker";
import { parseRfcFile, RfcValidationError } from "@/lib/rfc/parse-rfc";
import { validateRfcSecurity } from "@/lib/rfc/security";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    await requireAuth();
    return Response.json({ analyses: await repo.list() });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    await requireAuth();
    sameOrigin(request);
    await requireExecution();
    if (workerEnabled()) await boot().initialized;
    const uploadBytes = (process.env.VERCEL === "1" ? 4 : 5) * 1024 * 1024;
    let title: string, content: string, config: z.infer<typeof ConfigSchema>;
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      if (
        Number(request.headers.get("content-length") || 0) >
        uploadBytes + 20000
      )
        throw new HttpError(413, "Archivo demasiado grande.");
      // Read via bounded bytes before multipart decoding, including chunked requests.
      const reader = request.body?.getReader();
      if (!reader) throw new HttpError(400, "Falta archivo.");
      let total = 0;
      const chunks: Uint8Array[] = [];
      for (;;) {
        const r = await reader.read();
        if (r.done) break;
        total += r.value.length;
        if (total > uploadBytes + 20000) {
          await reader.cancel();
          throw new HttpError(413, "Archivo demasiado grande.");
        }
        chunks.push(r.value);
      }
      const form = await new Request(request.url, {
        method: "POST",
        headers: { "content-type": request.headers.get("content-type")! },
        body: Buffer.concat(chunks),
      }).formData();
      const file = form.get("rfc");
      if (!(file instanceof File))
        throw new HttpError(400, "Adjuntá PDF o Markdown.");
      const document = await parseRfcFile(file);
      title = document.name;
      content = document.content;
      config = ConfigSchema.parse({
        strategy: form.get("strategy") || "debate",
        rounds: Number(form.get("rounds") || 1),
      });
    } else {
      const data = z
        .object({
          title: z.string().trim().min(2).max(120),
          content: z.string().trim().min(80).max(30000),
          config: ConfigSchema,
        })
        .parse(await body(request, 150000));
      ({ title, content, config } = data);
    }
    validateRfcSecurity({ name: title, format: "markdown", content });
    const now = new Date().toISOString();
    const a: Analysis = {
      id: crypto.randomUUID(),
      title,
      status: "queued",
      phase: "extract",
      createdAt: now,
      updatedAt: now,
      documentHash: hash(content),
      chunks: chunkDocument(content),
      architecture: null,
      config,
      architectureVersion: 0,
      fingerprint: fingerprint(),
      threats: [],
      synthesis: null,
      debates: [],
      knowledge: [],
      steps: [],
      reviews: [],
      error: null,
    };
    await repo.create(a);
    await dispatch(a.id);
    return Response.json({ id: a.id, status: a.status }, { status: 202 });
  } catch (e) {
    if (e instanceof RfcValidationError)
      return Response.json({ error: e.message }, { status: 400 });
    return errorResponse(e);
  }
}
