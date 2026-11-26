import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import * as repo from "../src/server/repositories/sqlite";
import {
  hash,
  chunkDocument,
  validateArchitecture,
} from "../src/server/domain/rules";
import { fingerprint } from "../src/server/pipeline/runner";
import type { Analysis, Architecture } from "../src/shared/schemas";
const profiles: Record<
  string,
  { business: string; strategy: "single" | "stride" | "debate" }
> = {
  retail: { business: "Comercio", strategy: "single" },
  salud: { business: "Salud", strategy: "stride" },
  logistica: { business: "Logística", strategy: "debate" },
  educacion: { business: "Educación", strategy: "debate" },
  cooperativa: { business: "Finanzas", strategy: "stride" },
};
const c = await repo.db();
const seeded = [];
for (const file of (await readdir("demo/rfcs"))
  .filter((f) => f.endsWith(".md"))
  .sort(
    (a, b) =>
      Object.keys(profiles).indexOf(path.basename(a, ".md")) -
      Object.keys(profiles).indexOf(path.basename(b, ".md")),
  )) {
  const profile = profiles[path.basename(file, ".md")];
  const content = await readFile(path.join("demo/rfcs", file), "utf8");
  const chunks = chunkDocument(content),
    documentHash = hash(content);
  const existing = (
    await c.execute({
      sql: "SELECT id FROM analyses WHERE json_extract(payload,'$.documentHash')=? LIMIT 1",
      args: [documentHash],
    })
  ).rows[0];
  if (existing) {
    seeded.push({ id: existing.id, file, existing: true });
    continue;
  }
  const ref = (needle: string) => {
    const found = chunks.find((c) => c.text.includes(needle));
    if (!found) throw Error("Missing demo evidence");
    return found.id;
  };
  const flow = chunks.find((c) =>
    /PostgreSQL privado|PostgreSQL privada|PostgreSQL privado/.test(c.text),
  );
  if (!flow) throw Error("Missing topology");
  const auth = chunks.find((c) =>
    /autenticación|sesiones usan|valida JWT|comprueba firma|valida firmas/.test(
      c.text,
    ),
  );
  if (!auth) throw Error("Missing authentication description");
  const title = chunks[0].text.replace(/^#\s*/, "");
  const architecture: Architecture = {
    system: title,
    summary: flow.text,
    components: [
      {
        id: "C1",
        name: "Interfaz de usuario",
        description: "Aplicación web o móvil descrita en el documento.",
        evidenceIds: [flow.id],
      },
      {
        id: "C2",
        name: "API",
        description:
          "Servicio del negocio que valida solicitudes y accede a los datos.",
        evidenceIds: [flow.id],
      },
      {
        id: "C3",
        name: "Persistencia privada",
        description:
          "Almacenamiento privado del negocio; no acepta conexiones desde la interfaz.",
        evidenceIds: [flow.id],
      },
    ],
    actors: [
      {
        id: "A1",
        name: "Usuario autenticado",
        description: "Usuario del negocio con una sesión válida.",
        evidenceIds: [auth.id],
      },
    ],
    assets: [
      {
        id: "S1",
        name: "Datos del negocio",
        description: "Registros sintéticos descritos en el documento del caso.",
        evidenceIds: [flow.id],
      },
    ],
    flows: [
      {
        id: "F1",
        from: "C1",
        to: "C2",
        data: "Solicitudes del negocio sobre TLS.",
        evidenceIds: [flow.id],
      },
      {
        id: "F2",
        from: "C2",
        to: "C3",
        data: "Lectura y escritura de registros del negocio.",
        evidenceIds: [flow.id],
      },
    ],
    trustBoundaries: [
      {
        id: "B1",
        name: "Interfaz y API",
        description:
          "Límite entre datos del cliente y decisiones de autorización del servidor.",
        evidenceIds: [flow.id],
      },
    ],
    controls: [
      {
        id: "K1",
        name: "Controles documentados",
        description: auth.text,
        evidenceIds: [auth.id],
      },
    ],
    assumptions: [],
    questions: [],
  };
  validateArchitecture(architecture, chunks);
  ref("Caso sintético");
  const now = new Date().toISOString();
  const a: Analysis = {
    id: crypto.randomUUID(),
    title,
    status: "awaiting_confirmation",
    phase: "analyze",
    createdAt: now,
    updatedAt: now,
    documentHash,
    chunks,
    architecture,
    config: { strategy: profile.strategy, rounds: 1 },
    architectureVersion: 0,
    fingerprint: fingerprint(),
    threats: [],
    synthesis: null,
    debates: [],
    knowledge: [],
    steps: [],
    reviews: [],
    error: null,
    demo: {
      kind: "synthetic",
      business: profile.business,
      architectureSource: "authored_reference",
    },
  };
  await repo.create(a);
  seeded.push({ id: a.id, file, business: profile.business });
}
console.log(JSON.stringify({ seeded }, null, 2));
c.close();
