"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { ToolMetrics, Baseline } from "@/shared/metrics";
import { LogoutButton } from "./logout-button";
import { WorkspaceNav } from "./workspace-nav";
const number = (n: number) =>
  n.toLocaleString("es-UY", { maximumFractionDigits: 1 });
const hours = (r: { min: number; max: number }) =>
  `${number(r.min)}–${number(r.max)} h`;
const time = (ms: number | null) =>
  ms === null
    ? "Sin medir"
    : ms < 60000
      ? `${number(ms / 1000)} s`
      : `${number(ms / 60000)} min`;
const states: Record<string, string> = {
  completed: "Completado",
  awaiting_confirmation: "Revisar arquitectura",
  queued: "En cola",
  running: "En ejecución",
  failed: "Falló",
  cancelled: "Cancelado",
  interrupted: "Interrumpido",
};
export function MetricsDashboard() {
  const [data, setData] = useState<ToolMetrics | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState("");
  async function load(options?: RequestInit) {
    const response = await fetch("/api/metrics", {
      cache: "no-store",
      ...options,
    });
    if (response.status === 401) {
      window.location.replace("/login");
      throw Error("La sesión terminó.");
    }
    const body = await response.json().catch(() => null);
    if (!response.ok || !body)
      throw Error(body?.error || "No pudimos leer las métricas.");
    setData(body);
    setError("");
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  async function refresh() {
    setBusy(true);
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error de conexión");
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const baseline = Object.fromEntries(
      [...form].map(([key, value]) => [key, Number(value)]),
    ) as Baseline;
    setBusy(true);
    setSaved("");
    try {
      await load({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(baseline),
      });
      setSaved("Supuestos guardados en la base de datos.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="metrics-page">
      <header className="workspace-header">
        <div>
          <span className="eyebrow">THREAT MODELING AUTO</span>
          <span className="workspace-name">Registro de operaciones</span>
        </div>
        <LogoutButton />
      </header>
      <WorkspaceNav active="metrics" />
      <section className="metrics-heading">
        <div>
          <span className="eyebrow accent">
            EVIDENCIA, TAMBIÉN PARA LA HERRAMIENTA
          </span>
          <h1>
            El tiempo <em>también cuenta.</em>
          </h1>
          <p>
            Consumo y tiempos registrados. Impacto estimado con supuestos a la
            vista.
          </p>
        </div>
        <button disabled={busy} onClick={() => void refresh()}>
          {busy ? "Actualizando…" : "Actualizar datos"}
        </button>
      </section>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!data && !error && (
        <p role="status">Leyendo el registro de ejecuciones…</p>
      )}
      {data && (
        <>
          <section className="impact-panel" aria-labelledby="impact-title">
            <div className="section-heading">
              <div>
                <span className="eyebrow">ESCENARIO DE ESFUERZO HUMANO</span>
                <h2 id="impact-title">Lo que podría volver al sprint.</h2>
              </div>
              <span className="tag">Estimación, no tiempo humano medido</span>
            </div>
            <div className="impact-grid">
              <div>
                <strong>{hours(data.impact.perTm)}</strong>
                <span>ahorro humano estimado por TM</span>
              </div>
              <div>
                <strong>{hours(data.impact.sprint)}</strong>
                <span>
                  por sprint de {data.baseline.tmsPerSprintMin}–
                  {data.baseline.tmsPerSprintMax} TM
                </span>
              </div>
              <div>
                <strong>
                  {number(data.impact.percentage.min)}–
                  {number(data.impact.percentage.max)} %
                </strong>
                <span>reducción de esfuerzo estimada</span>
              </div>
            </div>
            <p>
              {hours(data.impact.manualHours)} manuales −{" "}
              {number(data.baseline.humanHoursPerTm)} h de preparación y
              revisión con la herramienta. La ejecución automática se informa
              aparte.
            </p>
            <p className="helper">
              Sobre {data.totals.uniqueCompletedDocuments} documentos distintos
              con una ejecución completa: {hours(data.impact.projectedHours)} de
              ahorro proyectado. Las repeticiones A/B/C no multiplican este
              cálculo. No se ha medido aún el trabajo humano real ni demostrado
              equivalencia de calidad.
            </p>
          </section>
          <section className="metrics-cards" aria-label="Métricas observadas">
            <article>
              <span className="eyebrow">EJECUCIONES</span>
              <strong>
                {number(data.totals.completed)} / {number(data.totals.analyses)}
              </strong>
              <p>completadas / creadas</p>
              <small>
                {data.totals.uniqueCompletedDocuments} documentos distintos ·{" "}
                {data.totals.fullyReviewedRuns} con todos los hallazgos
                revisados
              </small>
            </article>
            <article>
              <span className="eyebrow">TOKENS INFORMADOS</span>
              <strong>{number(data.totals.totalTokens)}</strong>
              <p>
                {number(data.totals.inputTokens)} entrada ·{" "}
                {number(data.totals.outputTokens)} salida
              </p>
              <small>
                {data.totals.unknownUsage
                  ? `${data.totals.unknownUsage} intentos con consumo ausente o parcial; el total es un mínimo conocido.`
                  : "Consumo informado por el proveedor; sin estimaciones de tokens."}
              </small>
            </article>
            <article>
              <span className="eyebrow">TIEMPO AUTOMÁTICO</span>
              <strong>{time(data.totals.durationMs)}</strong>
              <p>acumulado de todos los intentos</p>
              <small>
                Mediana por ejecución completa:{" "}
                {time(data.totals.medianCompletedMs)} · n=
                {data.totals.completedWithTiming}. Incluye reintentos; excluye
                pausas por cuota y la espera del operador.
              </small>
            </article>
            <article>
              <span className="eyebrow">REGISTRO DE INTENTOS</span>
              <strong>{data.totals.attempts}</strong>
              <p>
                {data.totals.failedAttempts} fallidos, cancelados o
                interrumpidos
              </p>
              <small>
                Los errores y sus recursos consumidos permanecen en el registro.
              </small>
            </article>
          </section>
          <section
            className="panel metrics-quality"
            aria-labelledby="quality-title"
          >
            <span className="eyebrow">CALIDAD BAJO REVISIÓN</span>
            <h2 id="quality-title">Un FP no se barre debajo de la alfombra.</h2>
            <p>
              {data.quality.findings} candidatas · {data.quality.pending}{" "}
              pendientes o inciertas. Sólo la última revisión de cada hallazgo
              entra en las cifras.
            </p>
            <div className="quality-grid">
              {(["human", "codex_development"] as const).map((method) => {
                const q = data.quality[method];
                return (
                  <article key={method}>
                    <h3>
                      {method === "human"
                        ? "Revisión humana"
                        : "Revisión automática · Codex"}
                    </h3>
                    <div className="quality-counts">
                      <strong>{q.falsePositives} FP</strong>
                      <span>
                        {q.truePositives} sustentados · n={q.classified}
                      </span>
                    </div>
                    <p>
                      Proporción FP:{" "}
                      {q.fpProportion === null
                        ? "Sin muestra"
                        : `${number(q.fpProportion * 100)} %`}
                      <br />
                      Precisión sobre clasificados:{" "}
                      {q.precision === null
                        ? "Sin muestra"
                        : `${number(q.precision * 100)} %`}
                    </p>
                    <small>
                      {q.unclassifiedRejects} descartes sin clasificación.{" "}
                      {method === "codex_development"
                        ? "Evaluación de desarrollo; no es etiquetado humano ciego."
                        : "Registrar FP exige un motivo en el hallazgo."}
                    </small>
                  </article>
                );
              })}
            </div>
            <p className="helper">
              Proporción FP = FP / (sustentados + FP). No es la tasa estadística
              FP/(FP+TN), ni exactitud global. Sin un conjunto independiente de
              amenazas esperadas no se calcula recall. Revisar únicamente lo
              generado no detecta todas las amenazas omitidas.
            </p>
          </section>
          <section className="panel">
            <h2>Consumo por proveedor y modelo</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Modelo",
                      "Intentos",
                      "Entrada",
                      "Salida",
                      "Tiempo",
                      "Consumo parcial",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.models.map((m) => (
                    <tr key={m.provider + m.model}>
                      <td>
                        {m.provider} / {m.model}
                      </td>
                      <td>{m.attempts}</td>
                      <td>{number(m.inputTokens)}</td>
                      <td>{number(m.outputTokens)}</td>
                      <td>{time(m.durationMs)}</td>
                      <td>{m.unknownUsage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.models.length && <p>No hay llamadas registradas.</p>}
          </section>
          <section className="panel">
            <h2>Expedientes y tiempos</h2>
            <p className="helper">
              Últimas 30 ejecuciones; los totales de arriba abarcan todo el
              historial.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Expediente",
                      "Estrategia",
                      "Estado",
                      "Tiempo automático",
                      "Tokens informados",
                      "Intentos",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.cases.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <a href={`/?analysis=${a.id}`}>{a.title}</a>
                      </td>
                      <td>{a.strategy}</td>
                      <td>{states[a.status] || a.status}</td>
                      <td>
                        {a.stats ? time(a.stats.durationMs) : "Sin ejecutar"}
                      </td>
                      <td>
                        {a.stats
                          ? number(a.stats.inputTokens + a.stats.outputTokens)
                          : "—"}
                        {a.stats?.unknownUsage ? " + desconocido" : ""}
                      </td>
                      <td>{a.stats?.attempts || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <details className="panel metric-assumptions">
            <summary>Supuestos del cálculo de impacto</summary>
            <p>
              Base acordada: 2–5 días manuales, jornadas de 8 h, 2–3 TM por
              sprint y 2 h humanas por TM con la herramienta. El intervalo
              compara escenarios; no es un intervalo de confianza.
            </p>
            <form
              key={JSON.stringify(data.baseline)}
              onSubmit={save}
              className="baseline-form"
            >
              {(
                [
                  ["hoursPerDay", "Horas por jornada", 1, 24],
                  ["manualDaysMin", "Días manuales · mínimo", 0.25, 60],
                  ["manualDaysMax", "Días manuales · máximo", 0.25, 60],
                  ["tmsPerSprintMin", "TM por sprint · mínimo", 1, 100],
                  ["tmsPerSprintMax", "TM por sprint · máximo", 1, 100],
                  [
                    "humanHoursPerTm",
                    "Horas humanas con la herramienta",
                    0,
                    500,
                  ],
                ] as const
              ).map(([key, label, min, max]) => (
                <label key={key}>
                  {label}
                  <input
                    name={key}
                    type="number"
                    defaultValue={data.baseline[key]}
                    min={min}
                    max={max}
                    step={key.startsWith("tms") ? 1 : 0.25}
                    required
                  />
                </label>
              ))}
              <button disabled={busy}>Guardar supuestos</button>
              {saved && <p role="status">{saved}</p>}
            </form>
          </details>
        </>
      )}
      <footer className="main-footer">
        <span>Construido por Cecilia Bertolo.</span>
        <span>Medir antes de concluir.</span>
      </footer>
    </main>
  );
}
