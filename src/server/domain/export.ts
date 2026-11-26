import type { Analysis } from "../../shared/schemas";
import { score } from "./rules";
export function markdown(a: Analysis) {
  const lines = [
    `# ${a.title}`,
    "",
    "Borrador académico asistido por IA. Requiere revisión humana. No acredita conformidad ni ausencia de riesgo.",
    `Estado: ${a.status} · Arquitectura v${a.architectureVersion} · Estrategia: ${a.config.strategy} · Rondas: ${a.config.rounds}`,
    `Entrada SHA-256: ${a.documentHash}`,
    `Configuración: ${a.fingerprint}`,
    "",
    "## Arquitectura",
    a.architecture ? JSON.stringify(a.architecture, null, 2) : "No disponible",
    "",
    "## Hallazgos",
  ];
  for (const t of a.threats) {
    const decision = a.synthesis?.decisions.find((d) => d.threatId === t.id);
    const review = [...a.reviews].reverse().find((r) => r.threatId === t.id);
    lines.push(
      `### ${t.id}: ${review?.title || t.title}`,
      `${review?.category || t.category} · DREAD provisional ${score(t).total}/10 · ${score(t).priority}`,
      `Síntesis: ${decision?.decision || "pendiente"} · Revisión: ${review?.decision || "pending"} · Clasificación: ${review?.classification || "sin clasificar"} · Método: ${review?.evaluationMethod === "codex_development" ? "Codex (evaluación automática de desarrollo)" : "humano"}`,
      t.scenario,
      `Prerequisitos: ${t.prerequisites.join("; ")}`,
      `Impacto: ${t.impact}`,
      `Mitigación: ${review?.mitigation || decision?.mitigation || t.mitigation}`,
      `Evidencia: ${t.evidenceIds.join(", ")} · Componentes: ${t.componentIds.join(", ")} · Fuentes: ${t.sourceIds.join(", ")}`,
      `Supuestos: ${t.assumptions.join("; ") || "Sin supuestos declarados"}`,
      `Motivo síntesis: ${decision?.reasoning || "No disponible"}`,
      `Motivo de revisión: ${review?.reason || "Pendiente"}`,
      "",
    );
  }
  lines.push(
    "## Debate",
    JSON.stringify(a.debates, null, 2),
    "## Fragmentos del documento",
    ...a.chunks.map((c) => `[${c.id}] ${c.text}`),
    "## Fuentes recuperadas",
    ...a.knowledge.map(
      (k) =>
        `[${k.id}] ${k.title} · ${k.section} · ${k.url}\n${k.text}\nVersión ${k.version} · SHA-256 ${k.hash}`,
    ),
    "## Métricas por intento",
    JSON.stringify(
      a.steps.map(({ output: _output, ...s }) => s),
      null,
      2,
    ),
    "## Historial de revisión",
    JSON.stringify(a.reviews, null, 2),
  );
  return lines.join("\n\n");
}
