import { createHash } from "node:crypto";
import type { Architecture, Chunk, Threat } from "../../shared/schemas";
export const hash = (value: unknown) =>
  createHash("sha256")
    .update(typeof value === "string" ? value : JSON.stringify(value))
    .digest("hex");
export function chunkDocument(input: string): Chunk[] {
  const chunks: Chunk[] = [];
  // Offsets refer to the normalized text, never to opaque PDF byte positions.
  const re = /[^\n]+(?:\n|$)/g;
  for (const match of input.matchAll(re)) {
    const paragraph = match[0].trim();
    if (!paragraph) continue;
    for (let offset = 0; offset < paragraph.length; offset += 700)
      chunks.push({
        id: `D${chunks.length + 1}`,
        text: paragraph.slice(offset, offset + 700),
        offset: (match.index ?? 0) + offset,
      });
  }
  return chunks;
}
export function validateArchitecture(a: Architecture, chunks: Chunk[]) {
  const ids = new Set(chunks.map((c) => c.id));
  const entities = [
    ...a.components,
    ...a.actors,
    ...a.assets,
    ...a.trustBoundaries,
    ...a.controls,
    ...a.flows,
  ];
  if (new Set(entities.map((e) => e.id)).size !== entities.length)
    throw new Error(
      `Architecture IDs must be unique across components, actors, assets, flows, boundaries and controls. Duplicate IDs: ${entities
        .filter(
          (e, i) => entities.findIndex((other) => other.id === e.id) !== i,
        )
        .map((e) => e.id)
        .join(", ")}. Use C/A/S/F/B/K prefixes respectively.`,
    );
  for (const entity of entities)
    for (const id of entity.evidenceIds)
      if (!ids.has(id)) throw new Error(`Unknown document evidence: ${id}`);
  const endpoints = new Set([...a.components, ...a.actors].map((c) => c.id));
  for (const f of a.flows)
    if (!endpoints.has(f.from) || !endpoints.has(f.to))
      throw new Error(
        `Unknown flow endpoint: ${f.id}, from=${f.from}, to=${f.to}. Allowed: ${[...endpoints].join(", ")}`,
      );
}
export function validateThreats(
  threats: Threat[],
  a: Architecture,
  chunks: Chunk[],
  sourceIds: string[],
) {
  const components = new Set(a.components.map((c) => c.id));
  const evidence = new Set(chunks.map((c) => c.id));
  const sources = new Set(sourceIds);
  if (new Set(threats.map((t) => t.id)).size !== threats.length)
    throw new Error("Duplicate threat ID.");
  for (const t of threats) {
    for (const id of t.componentIds)
      if (!components.has(id)) throw new Error(`Unknown component ${id}`);
    for (const id of t.evidenceIds)
      if (!evidence.has(id)) throw new Error(`Unknown evidence ${id}`);
    for (const id of t.sourceIds)
      if (!sources.has(id)) throw new Error(`Source was not retrieved: ${id}`);
  }
}
export function deduplicate(threats: Threat[]) {
  const seen = new Set<string>();
  return threats.filter((t) => {
    const key = `${t.category}:${[...t.componentIds].sort().join(",")}:${t.scenario.toLowerCase().replace(/\W/g, "")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export { score } from "../../shared/scoring";
