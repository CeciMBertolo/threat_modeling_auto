import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./auth";
export async function body(request: Request, max = 50_000) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Falta el contenido.");
  let total = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new HttpError(413, "Contenido demasiado grande.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
}
export function errorResponse(error: unknown) {
  if (error instanceof HttpError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        error: "Datos inválidos.",
        details: error.issues.map((i) => ({
          path: i.path,
          message: i.message,
        })),
      },
      { status: 400 },
    );
  // Never serialize provider responses, environment, uploaded documents or stack traces.
  console.error("[tm-api]", error instanceof Error ? error.name : "unknown");
  return NextResponse.json(
    {
      error:
        "No se pudo completar la operación. Consultá el estado del análisis.",
    },
    { status: 500 },
  );
}
