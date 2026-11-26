"use client";
import type { ReactNode } from "react";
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
  children,
}: {
  analysis: Analysis;
  now?: number;
  children?: ReactNode;
}) {
  const plan = executionPlan(a),
    waiting = a.status === "queued" && Boolean(a.waitingForQuotaUntil),
    resolved = plan.filter((s) =>
      ["completed", "reused", "skipped"].includes(s.state),
    ).length,
    current = plan.find((s) => ["running", "waiting"].includes(s.state)),
    caption =
      a.status === "completed"
        ? "Proceso finalizado"
        : waiting
          ? `Esperando cuota · ${a.waitingForStage}`
          : ["failed", "interrupted", "cancelled"].includes(a.status)
            ? "Ejecución detenida"
            : current
              ? `${current.name} · ${labels[current.state]}`
              : "Preparando siguiente etapa";
  return (
    <div className="execution-overview">
      <details className="execution-inspector">
        <summary>
          <span className="execution-summary-main">
            <b role="status">{caption}</b>
            <small>
              {resolved}/{plan.length} etapas
            </small>
          </span>
          <span className="execution-summary-action">
            Agentes y bitácora <span aria-hidden="true">⌄</span>
          </span>
        </summary>
        <section
          className="panel execution-timeline"
          aria-label="Progreso por agentes"
        >
          <div className="section-heading">
            <div>
              <span className="eyebrow">PASO A PASO</span>
              <h2>Etapas del análisis</h2>
            </div>
            <span className="tag">
              {resolved} / {plan.length} etapas resueltas
            </span>
          </div>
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
                    {stage.state === "waiting" &&
                    a.waitingForStage === stage.name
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
                          el.scrollIntoView({
                            block: "start",
                            behavior: "smooth",
                          });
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
        {children}
      </details>
      {waiting && (
        <p role="status" className="execution-wait">
          Continúa automáticamente a partir de{" "}
          {new Date(a.waitingForQuotaUntil!).toLocaleTimeString("es-UY")}. La
          pausa protege la cuota; podés cerrar esta pestaña.
        </p>
      )}
    </div>
  );
}
