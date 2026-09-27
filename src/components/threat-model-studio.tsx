"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import type { ThreatModelReport } from "@/domain/threat-model/schemas";

const severityLabel = { critical: "Crítica", high: "Alta", medium: "Media", low: "Baja" } as const;
type Filter = "all" | ThreatModelReport["findings"][number]["severity"];
type DashboardMetrics = { totalModels: number; totalThreats: number; estimatedAiCostUsd: number; estimatedImpactUsd: number; failed: Array<{ id: string; name: string; createdAt: string }> };
const emptyDashboard: DashboardMetrics = { totalModels: 0, totalThreats: 0, estimatedAiCostUsd: 0, estimatedImpactUsd: 0, failed: [] };

export default function ThreatModelStudio() {
  const [report, setReport] = useState<ThreatModelReport | null>(null);
  const [rfcFile, setRfcFile] = useState<File | null>(null);
  const rfcInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dashboard, setDashboard] = useState<DashboardMetrics>(emptyDashboard);
  const counts = useMemo(
    () => report?.findings.reduce((acc, finding) => ({ ...acc, [finding.severity]: acc[finding.severity] + 1 }), { critical: 0, high: 0, medium: 0, low: 0 }) ?? { critical: 0, high: 0, medium: 0, low: 0 },
    [report],
  );
  const visible = report ? (filter === "all" ? report.findings : report.findings.filter((item) => item.severity === filter)) : [];

  async function refreshDashboard() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    if (response.ok) setDashboard(await response.json());
  }

  useEffect(() => { void refreshDashboard(); }, []);

  function selectRfc(file: File | undefined) {
    if (!file) return;
    const extension = file.name.toLowerCase().split(".").pop();
    if (!extension || !["pdf", "md", "markdown"].includes(extension)) {
      setRfcFile(null);
      setError("El RFC debe ser un archivo PDF o Markdown (.md / .markdown).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setRfcFile(null);
      setError("El RFC supera el límite de 5 MB.");
      return;
    }
    setRfcFile(file);
    setError("");
  }

  function dropRfc(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    selectRfc(event.dataTransfer.files[0]);
  }

  function removeRfc() {
    setRfcFile(null);
    setError("");
    if (rfcInputRef.current) rfcInputRef.current.value = "";
  }

  async function analyze(event: FormEvent) {
    event.preventDefault();
    if (!rfcFile) {
      setError("Adjuntá un RFC válido antes de iniciar el análisis.");
      return;
    }
    setLoading(true);
    setError("");
    const payload = new FormData();
    payload.append("rfc", rfcFile);
    try {
      const response = await fetch("/api/threat-models", { method: "POST", body: payload });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setReport(data);
      setFilter("all");
      await refreshDashboard();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "No fue posible analizar el sistema.");
    } finally {
      setLoading(false);
    }
  }

  async function archiveFailed(id: string) {
    const response = await fetch(`/api/threat-models/${id}/archive`, { method: "POST" });
    if (!response.ok) {
      const data = await response.json();
      setError(data.error ?? "No fue posible archivar el análisis.");
      return;
    }
    await refreshDashboard();
  }

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Threat Modeling Auto, inicio"><span className="brand-mark">T</span><span>Threat Modeling <b>Auto</b></span></a>
      <div className="top-actions"><span className="status-pill"><i /> Motor listo</span>{report && <button className="ghost-button" onClick={() => window.print()}>Exportar reporte</button>}</div>
    </header>
    <section className="workspace" id="top">
      <aside className="input-panel">
        <div className="eyebrow"><span>01</span> RFC del sistema</div>
        <h1>Subí la arquitectura.<br /><em>Detectamos las grietas.</em></h1>
        <p className="lede">El RFC es la única entrada. Inferimos el contexto técnico y ejecutamos una revisión adversarial Red Team / Blue Team.</p>
        <form onSubmit={analyze}>
          <div className={`rfc-upload rfc-upload-large ${rfcFile ? "ready" : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={dropRfc}>
            <input ref={rfcInputRef} id="rfc-file" className="file-input" type="file" accept=".pdf,.md,.markdown,application/pdf,text/markdown,text/plain" onChange={(event) => selectRfc(event.target.files?.[0])} />
            <label htmlFor="rfc-file" className="upload-label">
              <span className="upload-icon" aria-hidden="true">↑</span>
              <span><b>{rfcFile ? rfcFile.name : "Arrastrá o seleccioná el RFC"}</b><small>{rfcFile ? `${(rfcFile.size / 1024).toFixed(0)} KB · listo para analizar` : "PDF o Markdown · máximo 5 MB"}</small></span>
              <span className="required-chip">{rfcFile ? "Validado" : "Requerido"}</span>
            </label>
            {rfcFile && <button type="button" className="remove-file" onClick={removeRfc} aria-label="Quitar RFC">Quitar</button>}
          </div>
          <div className="analysis-steps" aria-label="Proceso de análisis"><span><b>1</b> Extraer contexto</span><span><b>2</b> Atacar supuestos</span><span><b>3</b> Validar controles</span></div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="analyze-button" disabled={loading || !rfcFile}>{loading ? <><span className="spinner" />Modelando amenazas…</> : !rfcFile ? <>Adjuntá un RFC para continuar</> : <>Ejecutar análisis <span>↗</span></>}</button>
          <p className="mode-note">El archivo se procesa en el servidor. Las credenciales nunca llegan al navegador.</p>
        </form>
        <section className="portfolio-dashboard" aria-label="Salud de riesgo acumulada">
          <div className="dashboard-title"><div><span>Portafolio</span><h2>Salud de riesgo</h2></div><small>Estimaciones acumuladas</small></div>
          <div className="dashboard-grid">
            <div><strong>{dashboard.totalModels}</strong><span>Modelos realizados</span></div>
            <div><strong>{dashboard.totalThreats}</strong><span>Amenazas detectadas</span></div>
            <div><strong>US$ {dashboard.estimatedAiCostUsd.toFixed(3)}</strong><span>Costo IA aproximado</span></div>
            <div><strong>US$ {Math.round(dashboard.estimatedImpactUsd).toLocaleString("es-AR")}</strong><span>Impacto expuesto estimado</span></div>
          </div>
          {dashboard.failed.length > 0 && <div className="failed-runs"><b>Análisis fallidos</b>{dashboard.failed.map((item) => <div key={item.id}><span><strong>{item.name}</strong><small>{new Date(item.createdAt).toLocaleDateString("es-AR")}</small></span><button type="button" onClick={() => void archiveFailed(item.id)}>Archivar</button></div>)}</div>}
          <p className="economics-note">Costo basado en tokens estimados y tarifa del modelo configurado. Impacto basado en severidad, probabilidad e impacto; no reemplaza una evaluación financiera.</p>
        </section>
      </aside>
      <section className={`report-panel ${report ? "" : "report-panel-empty"}`} aria-live="polite">
        {!report ? <div className="report-empty">
          <div className="empty-orbit"><span>T</span></div>
          <div className="eyebrow"><span>02</span> Informe priorizado</div>
          <h2>El análisis aparecerá acá</h2>
          <p>Adjuntá un RFC para obtener amenazas STRIDE, rutas de ataque, mitigaciones y riesgo residual priorizado.</p>
          <div className="empty-tags"><span>STRIDE</span><span>OWASP</span><span>Red Team</span><span>Blue Team</span></div>
        </div> : <>
          <div className="report-head">
            <div><div className="eyebrow"><span>02</span> Informe priorizado</div><h2>{report.system.name}</h2></div>
            <div className={`score-ring ${report.posture}`}><strong>{report.score}</strong><span>/ 100</span></div>
          </div>
          <div className="summary-card"><span className="pulse-dot" /><div><b>Postura {report.posture === "critical" ? "crítica" : report.posture === "elevated" ? "elevada" : report.posture === "controlled" ? "controlada" : "moderada"}</b><p>{report.summary}</p></div></div>
          <div className="metrics">{(["critical", "high", "medium", "low"] as const).map((key) => <button key={key} className={filter === key ? "active" : ""} onClick={() => setFilter(filter === key ? "all" : key)}><span className={`severity-dot ${key}`} /><strong>{counts[key]}</strong><small>{severityLabel[key]}</small></button>)}</div>
          <div className="report-meta"><span>{report.findings.length} hallazgos</span><span>STRIDE + OWASP</span><span>{new Date(report.createdAt).toLocaleDateString("es-AR")}</span></div>
          <div className="findings">{visible.map((finding, index) => <article className="finding" key={finding.id}>
            <div className="finding-index">{String(index + 1).padStart(2, "0")}</div>
            <div className="finding-body">
              <div className="finding-title"><div><span className={`badge ${finding.severity}`}>{severityLabel[finding.severity]}</span><span className="stride">{finding.category}</span></div><b>Riesgo {finding.likelihood * finding.impact}/25</b></div>
              <h3>{finding.title}</h3><p>{finding.description}</p>
              <details><summary>Ver ruta de ataque y controles <span>＋</span></summary><div className="detail-grid"><div><h4>Ruta de ataque</h4><ol>{finding.attackPath.map((step) => <li key={step}>{step}</li>)}</ol></div><div><h4>Mitigaciones</h4><ul>{finding.mitigations.map((item) => <li key={item}>{item}</li>)}</ul><div className="control-list">{finding.controls.map((control) => <span key={control}>{control}</span>)}</div></div></div></details>
            </div>
          </article>)}</div>
          <footer className="report-footer"><div><span className="brand-mark small">T</span><p><b>Revisión Blue Team completada</b><br />Hallazgos deduplicados y riesgo residual estimado.</p></div><button className="print-button" onClick={() => window.print()}>Imprimir / PDF</button></footer>
        </>}
      </section>
    </section>
  </main>;
}
