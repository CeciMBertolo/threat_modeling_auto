"use client";
import { useEffect, useState, type FormEvent } from "react";
import {
  Stride,
  type Analysis,
  type Architecture,
  type Threat,
} from "@/shared/schemas";
import { ClientError, watchAnalysis } from "@/shared/watch-analysis";
import { score } from "@/shared/scoring";
import { LogoutButton } from "./logout-button";
import { TraceMap } from "./trace-map";
import { ExperimentOverview } from "./experiment-overview";
import { WorkspaceNav } from "./workspace-nav";
type History = {
  id: string;
  title: string;
  status: string;
  created_at: string;
}[];
const statusLabels: Record<string, string> = {
  queued: "En cola",
  running: "En ejecución",
  awaiting_confirmation: "Revisar arquitectura",
  completed: "Completado",
  failed: "Falló",
  interrupted: "Interrumpido",
  cancelled: "Cancelado",
};
const sample = `# Portal de pedidos\nEl sistema tiene un navegador web, una API Node.js pública y una base PostgreSQL privada.\nLos clientes se autentican con JWT verificado en la API. El navegador envía HTTPS a la API y la API consulta PostgreSQL.\nGET /orders/:id permite a cualquier cliente autenticado consultar un pedido por ID sin comprobar su propietario. Los pedidos contienen nombre, dirección y total.\nPOST /admin/export acepta el rol desde el cuerpo JSON enviado por el cliente y exporta todos los pedidos sin comprobar privilegios en el servidor.\nGET /search concatena el parámetro q en una sentencia SQL ejecutada por la API con una cuenta que puede leer y modificar pedidos.\nNo hay límites de solicitudes en la API. El frontend no se conecta directamente a la base.\nLas exportaciones no quedan registradas en logs. La red privada sólo acepta conexiones PostgreSQL desde la API.\n`;
const translations: Record<string, string> = {
  critical: "Crítica",
  high: "Alta",
  medium: "Media",
  low: "Baja",
  keep: "Conservar",
  uncertain: "Incierta",
  reject: "Descartar",
  supported: "Sustentada",
  unsupported: "Sin sustento",
  confirmed: "Confirmada",
  rejected: "Rechazada",
  pending: "Pendiente",
};
async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: "no-store", ...options });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401) window.location.assign("/login");
    throw new ClientError(
      data?.error || "No se pudo completar la operación.",
      r.status,
    );
  }
  if (data === null)
    throw new ClientError(
      "El servidor no devolvió una respuesta válida. Volvé a intentarlo.",
      502,
    );
  return data as T;
}
const post = (value: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(value),
});
function sourceLabel(s: string) {
  return translations[s] || s;
}
export default function ThreatModelStudio({
  uploadLimitMb = 5,
  executionEnabled = true,
}: {
  uploadLimitMb?: number;
  executionEnabled?: boolean;
}) {
  const [history, setHistory] = useState<History>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [strategy, setStrategy] = useState<"single" | "stride" | "debate">(
    "debate",
  );
  const [rounds, setRounds] = useState(1);
  const [tab, setTab] = useState("findings");
  const [editor, setEditor] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  async function refreshHistory() {
    const data = await api<{ analyses: History }>("/api/analyses");
    setHistory(data.analyses);
  }
  useEffect(() => {
    void refreshHistory().catch((e) => setError(String(e.message)));
    const existing = new URLSearchParams(window.location.search).get(
      "analysis",
    );
    if (existing) setId(existing);
  }, []);
  const historyPending = history.some((item) =>
    ["queued", "running"].includes(item.status),
  );
  useEffect(() => {
    if (!historyPending) return;
    const timer = setInterval(() => {
      void refreshHistory().catch(() => {});
    }, 4000);
    return () => clearInterval(timer);
  }, [historyPending]);
  useEffect(() => {
    if (!id) {
      setAnalysis(null);
      return;
    }
    const reconnecting = "Se perdió la conexión. Reintentando automáticamente…";
    return watchAnalysis({
      read: () => api<Analysis>(`/api/analyses/${id}`),
      onValue: (data) => {
        setAnalysis(data);
        setError((value) => (value === reconnecting ? "" : value));
        if (!["queued", "running"].includes(data.status))
          void refreshHistory().catch(() => {});
      },
      onError: (e, retrying) =>
        setError(
          retrying
            ? reconnecting
            : e instanceof Error
              ? e.message
              : "No se pudo cargar el análisis.",
        ),
    });
  }, [id, busy]);
  useEffect(() => {
    if (analysis?.status !== "running") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [analysis?.status]);
  useEffect(() => {
    if (selected)
      document
        .getElementById("finding-detail")
        ?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [selected]);
  function open(value: string | null) {
    if (value !== id) setAnalysis(null);
    setId(value);
    setSelected(null);
    setEditor(null);
    setError("");
    setTab("findings");
    window.history.replaceState(null, "", value ? `?analysis=${value}` : "/");
  }
  async function action(name: string, value: unknown = {}) {
    if (!id) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/analyses/${id}/${name}`, post(value));
      setAnalysis(await api<Analysis>(`/api/analyses/${id}`));
      await refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let options: RequestInit;
      if (file) {
        if (file.size > uploadLimitMb * 1024 * 1024)
          throw new Error(`El archivo supera ${uploadLimitMb} MB.`);
        const form = new FormData();
        form.set("rfc", file);
        form.set("strategy", strategy);
        form.set("rounds", String(rounds));
        options = { method: "POST", body: form };
      } else options = post({ title, content, config: { strategy, rounds } });
      const value = await api<{ id: string }>("/api/analyses", options);
      open(value.id);
      await refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }
  async function rerun() {
    if (!id) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>(
        `/api/analyses/${id}/rerun`,
        post({ strategy, rounds }),
      );
      open(result.id);
      await refreshHistory();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo repetir.");
    } finally {
      setBusy(false);
    }
  }
  const active = analysis && ["queued", "running"].includes(analysis.status);
  const used =
    analysis?.steps.reduce(
      (sum, s) =>
        sum + (s.usage?.inputTokens || 0) + (s.usage?.outputTokens || 0),
      0,
    ) || 0;
  const finding =
    analysis?.threats.find((t) => t.id === selected) || analysis?.threats[0];
  const latestReviews = new Map(analysis?.reviews.map((r) => [r.threatId, r]));
  const reviewed = [...latestReviews.values()].filter(
    (r) => r.decision !== "pending",
  ).length;
  return (
    <div className="studio">
      <aside className="sidebar">
        <a
          className="brand"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            open(null);
          }}
        >
          <span className="brand-symbol" aria-hidden="true">
            [t/m]
          </span>
          <span>
            THREAT MODELING<b>LA SALA DE ANÁLISIS</b>
          </span>
        </a>
        <button className="new-button" onClick={() => open(null)}>
          Abrir expediente
        </button>
        <div className="sidebar-label">ARCHIVO DE CASOS</div>
        <nav className="history" aria-label="Análisis guardados">
          {!history.length && (
            <p className="muted">Tus análisis aparecerán acá.</p>
          )}
          {history.map((item) => (
            <button
              key={item.id}
              className={id === item.id ? "selected" : ""}
              onClick={() => open(item.id)}
            >
              <span>{item.title}</span>
              <small>{statusLabels[item.status] || item.status}</small>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p>Construido por Cecilia Bertolo.</p>
        </div>
      </aside>
      <main className="main">
        <header className="workspace-header">
          <div>
            <span className="eyebrow">THREAT MODELING AUTO</span>
            <span className="workspace-name">Mesa de investigación</span>
          </div>
          <div className="workspace-actions">
            <span className="edition">Edición académica</span>
            <LogoutButton />
          </div>
        </header>
        <WorkspaceNav active="cases" />
        {!executionEnabled && (
          <p className="helper banner" role="status">
            Sesión y archivo disponibles. Los análisis están en pausa hasta
            configurar el proveedor de IA.
          </p>
        )}
        {error && (
          <div className="error banner" role="alert">
            {error}
            <button className="text-button" onClick={() => setError("")}>
              Cerrar
            </button>
          </div>
        )}
        {!id ? (
          <>
            <section className="intro">
              <div className="intro-copy">
                <span className="eyebrow accent">
                  PENSAR COMO ATACANTE. CONSTRUIR COMO DEFENSOR.
                </span>
                <h1>
                  ¿Por dónde
                  <br />
                  <em>entrarían?</em>
                </h1>
                <p>
                  Traé la arquitectura. Investigamos las rutas de ataque,
                  confrontamos las defensas y dejamos las pruebas sobre la mesa.
                </p>
                <div className="intro-note">
                  <span className="case-mark" aria-hidden="true">
                    TM
                  </span>
                  <span>
                    El modelo propone.
                    <br />
                    <b>El criterio es tuyo.</b>
                  </span>
                </div>
              </div>
              <TraceMap />
            </section>
            <ExperimentOverview />
            <div className="create-grid">
              <section className="panel create-panel">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">EL EXPEDIENTE</span>
                    <h2>Abrir una investigación</h2>
                  </div>
                  <span className="tag">Documento de arquitectura</span>
                </div>
                <form onSubmit={create}>
                  <label>
                    Título del caso
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required={!file}
                      maxLength={120}
                      placeholder="Ej. Portal de pedidos"
                    />
                  </label>
                  <label>
                    Qué sabemos del sistema
                    <textarea
                      className="document-input"
                      value={content}
                      onChange={(e) => {
                        setContent(e.target.value);
                        setFile(null);
                      }}
                      required={!file}
                      minLength={80}
                      maxLength={30000}
                      placeholder="Describí componentes, actores, datos, autenticación, flujos y controles conocidos…"
                    />
                  </label>
                  <div className="input-tools">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        setTitle("Portal de pedidos");
                        setContent(sample);
                        setFile(null);
                      }}
                    >
                      Usar el caso de ejemplo
                    </button>
                    <span>{content.length.toLocaleString()} / 30.000</span>
                  </div>
                  <label className="file-upload">
                    O adjuntá un RFC: PDF o Markdown
                    <input
                      type="file"
                      accept=".pdf,.md,.markdown"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                    <small>
                      {file
                        ? file.name
                        : `Máximo ${uploadLimitMb} MB · PDF con texto, hasta 10 páginas · sin OCR`}
                    </small>
                  </label>
                  <div className="settings">
                    <label>
                      Estrategia
                      <select
                        value={strategy}
                        onChange={(e) =>
                          setStrategy(e.target.value as typeof strategy)
                        }
                      >
                        <option value="single">A · Una generación</option>
                        <option value="stride">B · STRIDE + síntesis</option>
                        <option value="debate">
                          C · STRIDE + debate + síntesis
                        </option>
                      </select>
                    </label>
                    {strategy === "debate" && (
                      <label>
                        Debate
                        <select
                          value={rounds}
                          onChange={(e) => setRounds(Number(e.target.value))}
                        >
                          <option value={1}>1 ronda Red / Blue</option>
                          <option value={2}>2 rondas Red / Blue</option>
                        </select>
                      </label>
                    )}
                  </div>
                  <button
                    className="primary"
                    disabled={busy || !executionEnabled}
                  >
                    {busy ? "Guardando…" : "Extraer arquitectura"}
                  </button>
                  <p className="helper">
                    Primero vas a confirmar la arquitectura. El análisis no
                    comienza sin tu revisión.
                  </p>
                </form>
              </section>
              <aside className="method-panel">
                <span className="eyebrow">EL MÉTODO</span>
                <h2>La mesa de trabajo.</h2>
                <p className="method-lead">
                  Ataque, defensa y contraste. Cada conclusión vuelve al
                  documento.
                </p>
                <ol className="method-list">
                  <li>
                    <b>Architecture Parser</b>
                    <span>Reconstruye componentes, flujos y controles.</span>
                  </li>
                  <li>
                    <b>STRIDE Analyst</b>
                    <span>Traza escenarios de amenaza.</span>
                  </li>
                  <li>
                    <b>Red Team / Blue Team</b>
                    <span>
                      Un rol cuestiona el ataque; el otro responde con
                      controles.
                    </span>
                  </li>
                  <li>
                    <b>Synthesis</b>
                    <span>Reúne argumentos sin borrar desacuerdos.</span>
                  </li>
                  <li>
                    <b>Revisión humana</b>
                    <span>Confirmás, corregís o rechazás.</span>
                  </li>
                </ol>
                <div className="knowledge-note">
                  <b>Biblioteca de referencia</b>
                  <p>OWASP · NIST · Microsoft STRIDE</p>
                  <small>
                    Corpus curado y versionado. Cada fuente y fragmento quedan
                    en el reporte.
                  </small>
                </div>
              </aside>
            </div>
          </>
        ) : !analysis ? (
          <div className="panel loading" role="status">
            Cargando análisis…
          </div>
        ) : (
          <>
            <section className="analysis-title">
              <div>
                <span className="eyebrow">
                  EXPEDIENTE · {analysis.config.strategy.toUpperCase()}
                </span>
                <h1>{analysis.title}</h1>
                <p>
                  {new Date(analysis.createdAt).toLocaleString("es-UY")} ·
                  Arquitectura v{analysis.architectureVersion}
                </p>
              </div>
              <span className={`state ${analysis.status}`}>
                {statusLabels[analysis.status]}
              </span>
            </section>
            {analysis.demo && (
              <section className="demo-context">
                <span className="eyebrow">
                  CASO SINTÉTICO · {analysis.demo.business.toUpperCase()}
                </span>
                <p>
                  Arquitectura de referencia preparada para esta demo, sin
                  extracción por IA. Los intentos y resultados del análisis se
                  registran al ejecutarlo.
                </p>
                <details>
                  <summary>Leer el RFC del caso</summary>
                  {analysis.chunks.map((c) => (
                    <p key={c.id}>{c.text}</p>
                  ))}
                </details>
              </section>
            )}
            {analysis.parentId && (
              <p className="helper">
                Arquitectura reutilizada del{" "}
                <a href={`/?analysis=${analysis.parentId}`}>
                  análisis original
                </a>
                . Los agentes de esta ejecución se procesan nuevamente.
              </p>
            )}
            <div className="run-toolbar">
              <span>
                {analysis.steps.length} intentos registrados ·{" "}
                {used.toLocaleString()} tokens informados
              </span>
              <div>
                {active && (
                  <button
                    disabled={busy}
                    className="danger-button"
                    onClick={() => void action("cancel")}
                  >
                    Detener ejecución
                  </button>
                )}
                {["failed", "interrupted", "cancelled"].includes(
                  analysis.status,
                ) && (
                  <button
                    disabled={busy || !executionEnabled}
                    onClick={() => void action("resume")}
                  >
                    Reanudar desde checkpoints
                  </button>
                )}
                <a
                  className="button secondary"
                  href={`/api/analyses/${id}/export?format=json`}
                >
                  JSON
                </a>
                <a
                  className="button secondary"
                  href={`/api/analyses/${id}/export`}
                >
                  Markdown
                </a>
              </div>
            </div>
            {analysis.error && (
              <p className="error" role="alert">
                {analysis.error}
              </p>
            )}
            {(active ||
              analysis.status === "failed" ||
              analysis.status === "interrupted") && (
              <section className="panel progress-panel">
                <div className="section-heading">
                  <h2>
                    {analysis.status === "queued"
                      ? "Esperando turno en el modelo"
                      : active
                        ? "Los agentes están trabajando"
                        : "Ejecución detenida"}
                  </h2>
                  <span className="tag">Progreso real por etapa</span>
                </div>
                <p className="muted">
                  Cada etapa se registra al ejecutarse. Podés cerrar esta
                  pestaña: el trabajo continúa y conserva sus checkpoints.
                </p>
                <div className="step-list">
                  {!analysis.steps.length && (
                    <span>
                      {analysis.phase === "extract"
                        ? "Preparando Architecture Parser…"
                        : "Preparando STRIDE Analyst…"}
                    </span>
                  )}
                  {analysis.steps.map((s, i) => (
                    <div
                      className={`step ${s.status}`}
                      key={`${s.name}-${s.attempt}`}
                    >
                      <span className="step-indicator">
                        {s.status === "completed"
                          ? "✓"
                          : s.status === "running"
                            ? "◌"
                            : "!"}
                      </span>
                      <div>
                        <b>{s.name}</b>
                        <small>
                          Intento {s.attempt} ·{" "}
                          {s.status === "running"
                            ? Math.max(
                                0,
                                Math.floor(
                                  (now - new Date(s.startedAt).getTime()) /
                                    1000,
                                ),
                              )
                            : Math.round(s.durationMs / 1000)}{" "}
                          s
                        </small>
                        {s.error && <small className="error">{s.error}</small>}
                      </div>
                      <span className="step-order">{i + 1}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {analysis.steps.length > 0 && (
              <section className="panel agent-log" id="agent-log">
                <span className="eyebrow">REGISTRO DE LOS AGENTES</span>
                <h2>Bitácora de ejecución.</h2>
                <p className="helper">
                  Respuestas estructuradas, errores y consumo por intento. Abrí
                  una etapa para inspeccionar su salida registrada.
                </p>
                {analysis.steps.map((s) => (
                  <details
                    key={`${s.name}-${s.attempt}`}
                    className="agent-log-entry"
                  >
                    <summary>
                      {s.name} · intento {s.attempt} · {s.status}
                    </summary>
                    <p className="helper">
                      {new Date(s.startedAt).toLocaleString("es-UY")} ·{" "}
                      {(s.durationMs / 1000).toFixed(1)} s ·{" "}
                      {s.usage?.provider || "Proveedor sin respuesta"} /{" "}
                      {s.usage?.model || "Modelo sin respuesta"}
                      <br />
                      Entrada: {s.usage?.inputTokens ?? "Desconocida"} · Salida:{" "}
                      {s.usage?.outputTokens ?? "Desconocida"}
                    </p>
                    {s.error && <p className="error">{s.error}</p>}
                    {s.output !== undefined ? (
                      <pre>{JSON.stringify(s.output, null, 2)}</pre>
                    ) : (
                      <p>La respuesta todavía no fue registrada.</p>
                    )}
                  </details>
                ))}
              </section>
            )}
            {analysis.architecture && (
              <details
                className="panel architecture-panel"
                open={analysis.status === "awaiting_confirmation"}
              >
                <summary className="architecture-summary">
                  {analysis.status === "awaiting_confirmation"
                    ? analysis.demo
                      ? "Revisar arquitectura de referencia"
                      : "Revisar arquitectura extraída"
                    : `Arquitectura confirmada · ${analysis.architecture.components.length} componentes`}
                </summary>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">
                      ARQUITECTURA{" "}
                      {analysis.architectureVersion
                        ? "CONFIRMADA"
                        : "POR CONFIRMAR"}
                    </span>
                    <h2>
                      {analysis.demo
                        ? "Arquitectura de referencia del caso."
                        : "Esto entendimos del sistema."}
                    </h2>
                  </div>
                  {analysis.status === "awaiting_confirmation" && (
                    <button
                      className="secondary"
                      onClick={() =>
                        setEditor(
                          editor === null
                            ? JSON.stringify(analysis.architecture, null, 2)
                            : null,
                        )
                      }
                    >
                      {editor === null
                        ? "Corregir arquitectura"
                        : "Cerrar editor"}
                    </button>
                  )}
                </div>
                <p>{analysis.architecture.summary}</p>
                <div className="components-grid">
                  {analysis.architecture.components.map((c) => (
                    <div className="component" key={c.id}>
                      <span>{c.id}</span>
                      <b>{c.name}</b>
                      <p>{c.description}</p>
                      <small>Evidencia {c.evidenceIds.join(", ")}</small>
                    </div>
                  ))}
                </div>
                <details>
                  <summary>
                    Actores, activos, flujos, límites y controles
                  </summary>
                  <ArchitectureDetails architecture={analysis.architecture} />
                </details>
                {(analysis.architecture.questions.length > 0 ||
                  analysis.architecture.assumptions.length > 0) && (
                  <div className="assumptions">
                    <b>Incertidumbre que hay que resolver</b>
                    <ul>
                      {[
                        ...analysis.architecture.questions,
                        ...analysis.architecture.assumptions,
                      ].map((q, i) => (
                        <li key={i}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {editor !== null &&
                  analysis.status === "awaiting_confirmation" && (
                    <label>
                      Arquitectura estructurada editable
                      <textarea
                        className="json-editor"
                        value={editor}
                        onChange={(e) => setEditor(e.target.value)}
                        spellCheck={false}
                      />
                      <small>
                        Conservá IDs válidos y referencias D del documento.
                      </small>
                    </label>
                  )}
                {analysis.status === "awaiting_confirmation" && (
                  <>
                    <div className="confirm-row">
                      <p id="confirmation-help">
                        {executionEnabled
                          ? "Confirmá que representa tu sistema antes de analizar riesgos."
                          : "Todavía no se puede analizar: falta configurar el proveedor de IA y habilitar su ejecución. Podés revisar la arquitectura mientras tanto."}
                      </p>
                      <button
                        className="primary"
                        disabled={busy || !executionEnabled}
                        aria-describedby="confirmation-help"
                        aria-busy={busy}
                        onClick={() => {
                          try {
                            void action("confirm", {
                              architecture:
                                editor !== null
                                  ? JSON.parse(editor)
                                  : analysis.architecture,
                            });
                          } catch {
                            setError("El JSON de arquitectura no es válido.");
                          }
                        }}
                      >
                        {!executionEnabled
                          ? "Análisis no configurado"
                          : busy
                            ? "Confirmando…"
                            : "Confirmar y analizar"}
                      </button>
                    </div>
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                  </>
                )}
              </details>
            )}
            {analysis.status === "completed" && (
              <>
                <div className="result-summary">
                  <div>
                    <strong>{analysis.threats.length}</strong>
                    <span>Candidatas, incluidas las descartadas</span>
                  </div>
                  <div>
                    <strong>{analysis.debates.length}</strong>
                    <span>Rondas de debate completadas</span>
                  </div>
                  <div>
                    <strong>
                      {reviewed}/{analysis.threats.length}
                    </strong>
                    <span>Con revisión registrada</span>
                  </div>
                </div>
                <p className="report-notice">
                  Borrador asistido por IA. DREAD es provisional. Los roles
                  comparten modelo y pueden compartir sesgos.
                </p>
                <nav className="result-tabs" aria-label="Secciones del reporte">
                  {[
                    ["findings", "Hallazgos"],
                    ["debate", "Debate"],
                    ["sources", "Evidencia y fuentes"],
                    ["metrics", "Métricas"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      className={tab === key ? "active" : ""}
                      onClick={() => setTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                </nav>
                {tab === "findings" && (
                  <div className="findings-grid">
                    <div className="threat-list">
                      {analysis.threats.map((t) => (
                        <button
                          className={finding?.id === t.id ? "selected" : ""}
                          key={t.id}
                          onClick={() => {
                            if (selected === t.id)
                              document
                                .getElementById("finding-detail")
                                ?.scrollIntoView({
                                  block: "start",
                                  behavior: "auto",
                                });
                            else setSelected(t.id);
                          }}
                        >
                          <span className={`priority ${score(t).priority}`}>
                            {sourceLabel(score(t).priority)} · {score(t).total}
                            /10
                          </span>
                          <b>
                            {[...analysis.reviews]
                              .reverse()
                              .find((r) => r.threatId === t.id)?.title ||
                              t.title}
                          </b>
                          <small>
                            {[...analysis.reviews]
                              .reverse()
                              .find((r) => r.threatId === t.id)?.category ||
                              t.category}{" "}
                            · {t.id}
                          </small>
                          <span className="decision-label">
                            Síntesis:{" "}
                            {sourceLabel(
                              analysis.synthesis?.decisions.find(
                                (d) => d.threatId === t.id,
                              )?.decision || "pending",
                            )}
                          </span>
                          <span className="decision-label">
                            Revisión:{" "}
                            {sourceLabel(
                              latestReviews.get(t.id)?.decision || "pending",
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                    {finding ? (
                      <Finding
                        key={finding.id}
                        analysis={analysis}
                        threat={finding}
                        busy={busy}
                        review={(value) => void action("review", value)}
                      />
                    ) : (
                      <div className="panel">
                        <h2>No se propusieron amenazas.</h2>
                        <p>
                          Esto no demuestra ausencia de riesgo. Revisá la
                          arquitectura, preguntas pendientes y limitaciones del
                          modelo.
                        </p>
                      </div>
                    )}
                  </div>
                )}
                {tab === "debate" && (
                  <section className="panel">
                    <span className="eyebrow">RAZONAMIENTO AUDITABLE</span>
                    <h2>El desacuerdo también es un resultado.</h2>
                    {!analysis.debates.length && (
                      <p>
                        La estrategia seleccionada no ejecutó debate, o no hubo
                        amenazas candidatas.
                      </p>
                    )}
                    {analysis.debates.map((round) => (
                      <div key={round.round} className="debate-round">
                        <h3>Ronda {round.round}</h3>
                        <div className="debate-grid">
                          {(["red", "blue"] as const).map((team) => (
                            <div className={`team ${team}`} key={team}>
                              <span className="eyebrow">
                                {team.toUpperCase()} TEAM
                              </span>
                              <p>{round[team].summary}</p>
                              {round[team].observations.map((o) => (
                                <article key={o.threatId}>
                                  <b>
                                    {o.threatId} · {sourceLabel(o.assessment)}
                                  </b>
                                  <p>{o.reasoning}</p>
                                  <small>
                                    {o.proposal} · Evidencia{" "}
                                    {o.evidenceIds.join(", ") || "no citada"}
                                  </small>
                                </article>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    <h3>Síntesis final</h3>
                    <p>{analysis.synthesis?.summary}</p>
                  </section>
                )}
                {tab === "sources" && (
                  <section className="panel">
                    <h2>Separar evidencia de conocimiento.</h2>
                    <p className="muted">
                      El documento describe el sistema. Las fuentes orientan el
                      análisis y los controles; no prueban que exista una
                      vulnerabilidad.
                    </p>
                    <h3>Corpus recuperado · FTS5 / BM25</h3>
                    {!analysis.knowledge.length && (
                      <p>
                        No se encontraron coincidencias pertinentes. No se
                        agregaron referencias por defecto.
                      </p>
                    )}
                    {analysis.knowledge.map((k) => (
                      <article className="source-card" key={k.id}>
                        <span className="tag">{k.id}</span>
                        <h3>
                          <a href={k.url} target="_blank" rel="noreferrer">
                            {k.title}
                          </a>
                        </h3>
                        <p>{k.text}</p>
                        <small>
                          {k.section} · {k.version} · consulta {k.retrievedAt}
                        </small>
                        <details>
                          <summary>Procedencia y huella</summary>
                          <p>{k.license}</p>
                          <code>{k.hash}</code>
                        </details>
                      </article>
                    ))}
                    <h3>Documento normalizado</h3>
                    {analysis.chunks.map((c) => (
                      <div className="evidence" key={c.id}>
                        <b>{c.id}</b>
                        <p>{c.text}</p>
                      </div>
                    ))}
                  </section>
                )}
                {tab === "metrics" && (
                  <section className="panel">
                    <h2>Consumo medido. Supuestos explícitos.</h2>
                    <p className="muted">
                      Tokens informados por el proveedor. Un dato ausente se
                      muestra como desconocido. Estas cifras son consumo real;
                      no se estima un costo monetario sin una tarifa
                      configurada.
                    </p>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Etapa</th>
                            <th>Intento</th>
                            <th>Estado</th>
                            <th>Tiempo</th>
                            <th>Entrada</th>
                            <th>Salida</th>
                            <th>Modelo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.steps.map((s) => (
                            <tr key={`${s.name}-${s.attempt}`}>
                              <td>{s.name}</td>
                              <td>{s.attempt}</td>
                              <td>{s.status}</td>
                              <td>{(s.durationMs / 1000).toFixed(1)} s</td>
                              <td>{s.usage?.inputTokens ?? "Desconocido"}</td>
                              <td>{s.usage?.outputTokens ?? "Desconocido"}</td>
                              <td>{s.usage?.model ?? "Sin respuesta"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <h3>Reproducibilidad</h3>
                    <p className="helper">
                      SHA-256 de entrada: <code>{analysis.documentHash}</code>
                    </p>
                    <p className="helper">
                      Configuración, prompts y corpus:{" "}
                      <code>{analysis.fingerprint}</code>
                    </p>
                    <p>
                      La reproducibilidad conserva entradas y trazas.
                      Temperatura cero no garantiza salidas idénticas ni mejora
                      de precisión.
                    </p>
                  </section>
                )}
              </>
            )}
            {!active && analysis.architectureVersion > 0 && (
              <section className="panel rerun-panel">
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">COMPARACIÓN REPRODUCIBLE</span>
                    <h2>Repetir con la misma arquitectura.</h2>
                  </div>
                </div>
                <p className="muted">
                  Conserva documento y arquitectura confirmada. Crea otra
                  ejecución y vuelve a consultar el corpus actual; no copia
                  amenazas ni revisiones.
                </p>
                <div className="settings">
                  <label>
                    Estrategia de comparación
                    <select
                      value={strategy}
                      onChange={(e) =>
                        setStrategy(e.target.value as typeof strategy)
                      }
                    >
                      <option value="single">A · Una generación</option>
                      <option value="stride">B · STRIDE + síntesis</option>
                      <option value="debate">
                        C · STRIDE + debate + síntesis
                      </option>
                    </select>
                  </label>
                  {strategy === "debate" && (
                    <label>
                      Rondas de comparación
                      <select
                        value={rounds}
                        onChange={(e) => setRounds(Number(e.target.value))}
                      >
                        <option value={1}>1 ronda</option>
                        <option value={2}>2 rondas</option>
                      </select>
                    </label>
                  )}
                </div>
                <button
                  className="secondary"
                  onClick={() => void rerun()}
                  disabled={busy || !executionEnabled}
                >
                  Crear otra ejecución
                </button>
              </section>
            )}
            <div className="delete-row">
              {!active && (
                <button
                  className="text-button"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "¿Eliminar este análisis, sus fragmentos y revisiones?",
                      )
                    )
                      return;
                    try {
                      await api(`/api/analyses/${id}`, { method: "DELETE" });
                      open(null);
                      await refreshHistory();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Error");
                    }
                  }}
                >
                  Eliminar análisis y datos
                </button>
              )}
            </div>
          </>
        )}
        <footer className="main-footer">
          <span>Construido por Cecilia Bertolo.</span>
          <span>Arquitectura. Evidencia. Criterio.</span>
        </footer>
      </main>
    </div>
  );
}
function ArchitectureDetails({
  architecture: a,
}: {
  architecture: Architecture;
}) {
  return (
    <div className="architecture-detail">
      {[
        ["Actores", a.actors],
        ["Activos", a.assets],
        ["Límites de confianza", a.trustBoundaries],
        ["Controles documentados", a.controls],
      ].map(([label, entities]) => (
        <div key={label as string}>
          <h3>{label as string}</h3>
          {(entities as Architecture["actors"]).map((e) => (
            <p key={e.id}>
              <b>
                {e.id} · {e.name}
              </b>{" "}
              — {e.description} <small>({e.evidenceIds.join(", ")})</small>
            </p>
          ))}
        </div>
      ))}
      <div>
        <h3>Flujos</h3>
        {a.flows.map((f) => (
          <p key={f.id}>
            <b>
              {f.from} → {f.to}
            </b>
            : {f.data} <small>({f.evidenceIds.join(", ")})</small>
          </p>
        ))}
      </div>
    </div>
  );
}
function Finding({
  analysis: a,
  threat: t,
  busy,
  review,
}: {
  analysis: Analysis;
  threat: Threat;
  busy: boolean;
  review: (v: unknown) => void;
}) {
  const current = [...a.reviews].reverse().find((r) => r.threatId === t.id);
  const synthesis = a.synthesis?.decisions.find((d) => d.threatId === t.id);
  const [reason, setReason] = useState(current?.reason || "");
  const [mitigation, setMitigation] = useState(
    current?.mitigation || synthesis?.mitigation || t.mitigation,
  );
  const [decision, setDecision] = useState(current?.decision || "pending");
  const [fpMode, setFpMode] = useState(
    current?.classification === "false_positive",
  );
  const [category, setCategory] = useState(current?.category || t.category);
  const [title, setTitle] = useState(current?.title || t.title);
  return (
    <article id="finding-detail" className="panel finding-detail">
      <span className="eyebrow">
        {t.id} · {current?.category || t.category}
      </span>
      <h2>{current?.title || t.title}</h2>
      <p className="tag">
        Revisión: {sourceLabel(current?.decision || "pending")}
        {current?.classification === "false_positive" ? " · FP" : ""}
        {current?.evaluationMethod === "codex_development"
          ? " · Codex (desarrollo)"
          : ""}
      </p>
      <h3>Escenario propuesto por el modelo</h3>
      <p>{t.scenario}</p>
      <h3>Para que ocurra</h3>
      <ul>
        {t.prerequisites.map((p, i) => (
          <li key={i}>{p}</li>
        ))}
      </ul>
      <h3>Impacto</h3>
      <p>{t.impact}</p>
      <h3>Evidencia de arquitectura</h3>
      {t.evidenceIds.map((id) => (
        <blockquote key={id}>
          <b>{id}</b> {a.chunks.find((c) => c.id === id)?.text}
        </blockquote>
      ))}
      <p className="helper">
        Componentes: {t.componentIds.join(", ")} · Fuentes:{" "}
        {t.sourceIds.join(", ") || "Sin respaldo recuperado"}
      </p>
      {t.assumptions.length > 0 && (
        <div className="assumptions">
          <b>Supuestos, no hechos</b>
          <ul>
            {t.assumptions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      <h3>
        Decisión de síntesis: {sourceLabel(synthesis?.decision || "pending")}
      </h3>
      <p>{synthesis?.reasoning}</p>
      <p>{synthesis?.mitigation || t.mitigation}</p>
      <details>
        <summary>Desglose DREAD provisional · {score(t).total}/10</summary>
        <dl className="dread">
          {Object.entries(t.dread).map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}/10</dd>
            </div>
          ))}
        </dl>
        <p className="helper">
          Media aritmética calculada en código. Escala orientativa; no es
          probabilidad ni pérdida monetaria.
        </p>
      </details>
      <form
        className="review-form"
        onSubmit={(e) => {
          e.preventDefault();
          review({
            threatId: t.id,
            decision,
            reason,
            mitigation,
            category,
            title,
            classification:
              decision === "confirmed"
                ? "true_positive"
                : fpMode && decision === "rejected"
                  ? "false_positive"
                  : undefined,
            evaluationMethod: "human",
          });
        }}
      >
        <span className="eyebrow">TU CRITERIO CUENTA</span>
        <h3>Revisión humana</h3>
        <button
          type="button"
          className="fp-button"
          aria-pressed={fpMode}
          disabled={busy}
          onClick={() => {
            setDecision("rejected");
            setFpMode(true);
            document.getElementById("review-reason")?.focus();
          }}
        >
          FP · Marcar falso positivo
        </button>
        {fpMode && (
          <p className="helper">
            Explicá qué evidencia contradice el hallazgo y guardá el FP. Quedará
            registrado en las métricas.
          </p>
        )}
        <label>
          Título revisado
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            maxLength={160}
          />
        </label>
        <label>
          Categoría STRIDE revisada
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as typeof category)}
          >
            {Stride.options.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          Decisión
          <select
            value={decision}
            onChange={(e) => {
              setDecision(e.target.value as typeof decision);
              setFpMode(false);
            }}
          >
            <option value="pending">Pendiente</option>
            <option value="confirmed">Confirmar</option>
            <option value="rejected">Rechazar</option>
          </select>
        </label>
        <label>
          Mitigación revisada
          <textarea
            value={mitigation}
            onChange={(e) => setMitigation(e.target.value)}
            required
            minLength={3}
            maxLength={1200}
          />
        </label>
        <label>
          Motivo
          <textarea
            id="review-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            maxLength={1200}
            placeholder="Explicá tu decisión; queda en el historial."
          />
        </label>
        <button disabled={busy}>
          {fpMode ? "Guardar FP" : "Guardar revisión"}
        </button>
        {current && (
          <p className="helper" role="status">
            Última revisión: {sourceLabel(current.decision)} ·{" "}
            {new Date(current.createdAt).toLocaleString("es-UY")}
          </p>
        )}
      </form>
    </article>
  );
}
