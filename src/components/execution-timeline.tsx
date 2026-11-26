"use client";
import type { Analysis } from "@/shared/schemas";
import { executionPlan, type StageState } from "@/shared/execution-plan";
const labels: Record<StageState, string> = {
  pending: "Pendiente",
  running: "Ejecutándose",
  completed: "Completado",
  waiting: "Esperando",
  failed: "Detenido",
  skipped: "Omitido: sin candidatas",
  reused: "Arquitectura reutilizada",
};
export function ExecutionTimeline({
  analysis: a,
  now = Date.now(),
}: {
  analysis: Analysis;
  now?: number;
}) {
  const plan = executionPlan(a),
    waiting = a.status === "queued" && Boolean(a.waitingForQuotaUntil);
  return (
    <section
      className="panel execution-timeline"
      aria-label="Progreso por agentes"
    >
      <div className="section-heading">
        <div>
          <span className="eyebrow">PASO A PASO</span>
          <h2>
            {waiting
              ? "Esperando cuota de Groq"
              : a.status === "completed"
                ? "Ejecución completada"
                : "Los agentes, sobre la mesa."}
          </h2>
        </div>
        <span className="tag">
          {
            plan.filter((s) =>
              ["completed", "reused", "skipped"].includes(s.state),
            ).length
          }{" "}
          / {plan.length} etapas resueltas
        </span>
      </div>
      {waiting && (
        <p role="status" className="quota-notice">
          Pausa preventiva para cuidar la cuota. {a.waitingForStage} continuará
          automáticamente, no antes de{" "}
          {new Date(a.waitingForQuotaUntil!).toLocaleTimeString("es-UY")}. Podés
          cerrar esta pestaña.
        </p>
      )}
      <ol className="execution-stages">
        {plan.map((stage, i) => (
          <li key={stage.name} className={`execution-stage ${stage.state}`}>
            <span className="stage-number" aria-hidden="true">
              {stage.state === "completed" ? "✓" : i + 1}
            </span>
            <div>
              <b>{stage.name}</b>
              <span
                className="stage-state"
                role={stage.state === "running" ? "status" : undefined}
              >
                {stage.state === "waiting" && a.waitingForStage === stage.name
                  ? "Esperando cuota"
                  : labels[stage.state]}
              </span>
              {stage.attempts > 0 && (
                <small>
                  {stage.attempts} intento(s)
                  {stage.durationMs !== null
                    ? ` · ${((stage.state === "running" ? Math.max(0, now - new Date(a.steps[stage.logIndex].startedAt).getTime()) : stage.durationMs) / 1000).toFixed(1)} s`
                    : ""}
                </small>
              )}
              {stage.logIndex >= 0 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    const el = document.getElementById(
                      `trace-${stage.logIndex}`,
                    ) as HTMLDetailsElement | null;
                    if (el) {
                      el.open = true;
                      el.scrollIntoView({ block: "start", behavior: "smooth" });
                    }
                  }}
                >
                  Ver salida
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
