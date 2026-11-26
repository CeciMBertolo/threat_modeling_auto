import type { Analysis } from "./schemas";
import { score } from "./scoring";

export type CsvTable = { columns: string[]; rows: string[][] };
const labels: Record<string, string> = {
  keep: "Conservar",
  reject: "Descartar",
  uncertain: "Incierto",
  confirmed: "Confirmada",
  rejected: "Rechazada",
  pending: "Pendiente",
  true_positive: "Sustentado",
  false_positive: "FP",
  critical: "Crítica",
  high: "Alta",
  medium: "Media",
  low: "Baja",
};
const label = (value: string) => labels[value] || value;

// A quoted CSV cell can still be interpreted as a spreadsheet formula.
function safeCell(value: string) {
  const text = value.replaceAll("\0", "");
  return /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? "'" + text : text;
}

export function strideCsvTable(a: Analysis): CsvTable {
  const reviews = new Map(a.reviews.map((r) => [r.threatId, r]));
  const components = new Map(
    a.architecture?.components.map((c) => [c.id, c.name]),
  );
  const chunks = new Map(a.chunks.map((c) => [c.id, c.text]));
  const sources = new Map(
    a.knowledge.map((k) => [k.id, `${k.title} · ${k.url}`]),
  );
  return {
    columns: [
      "ID",
      "STRIDE",
      "Hallazgo",
      "Componentes",
      "Escenario",
      "Prerrequisitos",
      "Impacto",
      "Mitigación",
      "DREAD provisional / 10",
      "Prioridad",
      "Síntesis",
      "Motivo de síntesis",
      "Revisión",
      "Clasificación",
      "Método de revisión",
      "Motivo de revisión",
      "Evidencia",
      "Fuentes",
      "Supuestos",
    ],
    rows: a.threats.map((t) => {
      const review = reviews.get(t.id);
      const synthesis = a.synthesis?.decisions.find((s) => s.threatId === t.id);
      const risk = score(t);
      return [
        t.id,
        review?.category || t.category,
        review?.title || t.title,
        t.componentIds
          .map((id) => `${id} · ${components.get(id) || id}`)
          .join(" | "),
        t.scenario,
        t.prerequisites.join(" | "),
        t.impact,
        review?.mitigation || synthesis?.mitigation || t.mitigation,
        String(risk.total),
        label(risk.priority),
        label(synthesis?.decision || "pending"),
        synthesis?.reasoning || "",
        label(review?.decision || "pending"),
        review?.classification
          ? label(review.classification)
          : "Sin clasificar",
        !review
          ? "Sin revisión"
          : review.evaluationMethod === "codex_development"
            ? "Codex (desarrollo)"
            : "Humana",
        review?.reason || "",
        t.evidenceIds
          .map((id) => `${id} · ${chunks.get(id) || id}`)
          .join(" | "),
        t.sourceIds.map((id) => `${id} · ${sources.get(id) || id}`).join(" | "),
        t.assumptions.join(" | "),
      ].map(safeCell);
    }),
  };
}

export function serializeCsv(table: CsvTable) {
  const row = (cells: string[]) =>
    cells.map((cell) => `"${safeCell(cell).replaceAll('"', '""')}"`).join(",");
  return (
    "\uFEFF" + [table.columns, ...table.rows].map(row).join("\r\n") + "\r\n"
  );
}
