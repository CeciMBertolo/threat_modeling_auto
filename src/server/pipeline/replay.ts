import {
  ConfigSchema,
  type Analysis,
  type Config,
  ArchitectureSchema,
} from "../../shared/schemas";
import { validateArchitecture } from "../domain/rules";
import { retrieve } from "../knowledge/retriever";
import { fingerprint } from "./runner";
import * as repo from "../repositories/sqlite";
export async function replay(
  parent: Analysis,
  config: Config,
): Promise<Analysis> {
  if (
    !parent.architecture ||
    parent.architectureVersion < 1 ||
    !["completed", "failed", "cancelled", "interrupted"].includes(parent.status)
  )
    throw new Error("A confirmed, inactive architecture is required.");
  const architecture = ArchitectureSchema.parse(parent.architecture);
  validateArchitecture(architecture, parent.chunks);
  const now = new Date().toISOString();
  const a: Analysis = {
    ...structuredClone(parent),
    parentId: parent.id,
    id: crypto.randomUUID(),
    title: architecture.system,
    status: "queued",
    phase: "analyze",
    config: ConfigSchema.parse(config),
    createdAt: now,
    updatedAt: now,
    architecture,
    fingerprint: fingerprint(),
    knowledge: await retrieve(
      JSON.stringify(architecture) +
        " " +
        parent.chunks.map((c) => c.text).join(" "),
    ),
    steps: [],
    reviews: [],
    threats: [],
    debates: [],
    synthesis: null,
    error: null,
  };
  await repo.create(a);
  return a;
}
