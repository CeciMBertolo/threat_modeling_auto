import type { SystemInput } from "@/domain/threat-model/schemas";

const MAX_RFC_SIZE = 5 * 1024 * 1024;
const MAX_RFC_TEXT = 50_000;

export class RfcValidationError extends Error {}

export async function parseRfcFile(file: File): Promise<SystemInput["rfc"]> {
  if (!file.name || file.size === 0) throw new RfcValidationError("El RFC está vacío.");
  if (file.size > MAX_RFC_SIZE) throw new RfcValidationError("El RFC supera el límite de 5 MB.");

  const filename = file.name.toLowerCase();
  const isPdf = filename.endsWith(".pdf");
  const isMarkdown = filename.endsWith(".md") || filename.endsWith(".markdown");
  if (!isPdf && !isMarkdown) throw new RfcValidationError("El RFC debe ser un PDF o Markdown válido.");

  let content: string;
  if (isPdf) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") throw new RfcValidationError("El archivo no contiene un PDF válido.");
    // pdf.js expects these browser geometry globals even when it only extracts text.
    // Loading pdf-parse's Node worker first installs the @napi-rs/canvas shims that
    // are absent in Vercel's Node runtime. Keep the main parser import dynamic so
    // Turbopack cannot evaluate it before the shims exist.
    await import("pdf-parse/worker");
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data });
    try {
      content = (await parser.getText()).text;
    } catch {
      throw new RfcValidationError("No se pudo extraer texto del PDF. Verificá que no esté dañado o protegido.");
    } finally {
      await parser.destroy();
    }
  } else {
    content = await file.text();
  }

  const normalized = content.replace(/\u0000/g, " ").replace(/\s+/g, " ").trim();
  if (normalized.length < 40) throw new RfcValidationError("El RFC no contiene suficiente texto para iniciar el análisis.");

  return {
    name: file.name.slice(0, 180),
    format: isPdf ? "pdf" : "markdown",
    content: normalized.slice(0, MAX_RFC_TEXT),
  };
}
