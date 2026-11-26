"use client";
import { useEffect, useState } from "react";
type Experiment = {
  id: string;
  title: string;
  status: string;
  business: string | null;
  strategy: string;
  attempts: number;
  durationMs: number;
  knownTokens: number;
  unknownUsage: number;
};
const states: Record<string, string> = {
  completed: "Completado",
  queued: "En cola",
  running: "En ejecución",
  awaiting_confirmation: "Por confirmar",
  failed: "Falló",
  cancelled: "Cancelado",
  interrupted: "Interrumpido",
};
export function ExperimentOverview() {
  const [data, setData] = useState<{
      experiments: Experiment[];
      worker: { available: boolean };
    } | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function read() {
      try {
        const r = await fetch("/api/experiments", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (r.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!r.ok) throw Error("No pudimos actualizar los ensayos.");
        setData(await r.json());
        setError("");
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "No se pudo actualizar");
      } finally {
        if (!controller.signal.aborted)
          timer = setTimeout(() => void read(), 10000);
      }
    }
    void read();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  const rows = data?.experiments.filter((r) => r.business) || [];
  if (!rows.length && !error) return null;
  return (
    <details className="experiment-overview">
      <summary>
        <span>
          Ensayos del laboratorio <b>{rows.length} RFCs</b>
        </span>
        <span className="experiment-worker">
          {data?.worker.available
            ? "Ejecución disponible"
            : "Ejecución en pausa"}
        </span>
      </summary>
      <p className="helper">
        Casos sintéticos de distintos negocios. Tiempo y tokens corresponden a
        intentos registrados; no miden la precisión del modelo.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {[
                "Expediente",
                "Estrategia",
                "Estado",
                "Tiempo",
                "Tokens informados",
                "Intentos",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <a href={`/?analysis=${r.id}`}>{r.business}</a>
                </td>
                <td>
                  {
                    (
                      {
                        single: "A · STRIDE",
                        stride: "B · Síntesis",
                        debate: "C · Debate",
                      } as Record<string, string>
                    )[r.strategy]
                  }
                </td>
                <td>{states[r.status] || r.status}</td>
                <td>
                  {r.attempts
                    ? `${(r.durationMs / 60000).toFixed(1)} min`
                    : "Sin ejecutar"}
                </td>
                <td>
                  {r.attempts ? r.knownTokens.toLocaleString() : "—"}
                  {r.unknownUsage > 0 ? " + consumo desconocido" : ""}
                </td>
                <td>{r.attempts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
