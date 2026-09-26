"use client";
import { useMemo, useState, type FormEvent } from "react";
import type { SystemInput, ThreatModelReport } from "@/domain/threat-model/schemas";

const initialInput: SystemInput = {
  name: "Portal de proveedores", surface: "web", dataClassification: "confidential", internetExposed: true,
  authentication: "OIDC con MFA para administradores",
  components: "Next.js, API REST, almacenamiento de documentos y servicio de notificaciones",
  description: "Portal multi-tenant donde proveedores cargan contratos, consultan órdenes y administradores aprueban pagos.",
};
const demoSeed: ThreatModelReport = {
  id: "preview", createdAt: new Date().toISOString(), system: initialInput, posture: "elevated", score: 71,
  summary: "El portal presenta 3 riesgos prioritarios. La reducción más rápida proviene de reforzar identidad, autorización por recurso y límites operativos.", reviewNotes: ["Los hallazgos fueron deduplicados por ruta de ataque."],
  findings: [
    { id:"TM-001", title:"Secuestro de sesión por validación incompleta", category:"Spoofing", severity:"critical", likelihood:5, impact:5, description:"Un atacante podría reutilizar tokens fuera del contexto para el que fueron emitidos.", attackPath:["Obtiene un token reutilizable","Evade la validación de audiencia","Accede como la víctima"], evidence:["Superficie expuesta a Internet","OIDC declarado"], mitigations:["Validar issuer, audience, expiración y nonce","Rotar refresh tokens ante reutilización","Exigir MFA resistente a phishing"], controls:["OWASP ASVS V2","NIST IA-2"], residualRisk:"medium" },
    { id:"TM-002", title:"Acceso cruzado a documentos de otro tenant", category:"Elevation of Privilege", severity:"high", likelihood:4, impact:4, description:"Un identificador manipulable puede permitir consultar recursos de otra organización.", attackPath:["Enumera IDs de documentos","Cambia el ID en la API","El backend no valida pertenencia"], evidence:["Arquitectura multi-tenant","API REST"], mitigations:["Autorizar cada objeto en servidor","Probar accesos cruzados entre tenants","Usar identificadores no predecibles como defensa adicional"], controls:["OWASP API1:2023","CWE-639"], residualRisk:"low" },
    { id:"TM-003", title:"Datos sensibles en logs y errores", category:"Information Disclosure", severity:"medium", likelihood:3, impact:3, description:"Contratos o datos de pago podrían persistirse en telemetría y mensajes de error.", attackPath:["Provoca una excepción","El payload se registra completo","Accede a la observabilidad"], evidence:["Datos confidenciales","Sin reglas de redacción declaradas"], mitigations:["Redactar datos por defecto","Separar errores públicos de diagnósticos","Limitar acceso y retención"], controls:["OWASP ASVS V7","CWE-532"], residualRisk:"low" }
  ]
};
const severityLabel = { critical:"Crítica", high:"Alta", medium:"Media", low:"Baja" } as const;
const surfaceLabel = { web:"Aplicación web", api:"API / servicio", mobile:"Aplicación móvil", llm:"Producto con IA", internal:"Herramienta interna" } as const;

type Filter = "all" | ThreatModelReport["findings"][number]["severity"];
export default function ThreatModelStudio() {
  const [input, setInput] = useState<SystemInput>(initialInput); const [report, setReport] = useState<ThreatModelReport>(demoSeed);
  const [filter, setFilter] = useState<Filter>("all"); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  const counts = useMemo(() => report.findings.reduce((acc, finding) => ({...acc,[finding.severity]:acc[finding.severity]+1}), {critical:0,high:0,medium:0,low:0}), [report]);
  const visible = filter === "all" ? report.findings : report.findings.filter((item) => item.severity === filter);
  const update = <K extends keyof SystemInput>(key: K, value: SystemInput[K]) => setInput((current) => ({...current,[key]:value}));
  async function analyze(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError("");
    try { const response = await fetch("/api/threat-models", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(input) }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setReport(data); setFilter("all"); }
    catch (issue) { setError(issue instanceof Error ? issue.message : "No fue posible analizar el sistema."); }
    finally { setLoading(false); }
  }
  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Threat Modeling Auto, inicio"><span className="brand-mark">T</span><span>Threat Modeling <b>Auto</b></span></a>
      <div className="top-actions"><span className="status-pill"><i/> Motor listo</span><button className="ghost-button" onClick={() => window.print()}>Exportar reporte</button></div>
    </header>
    <section className="workspace" id="top">
      <aside className="input-panel">
        <div className="eyebrow"><span>01</span> Contexto del sistema</div>
        <h1>Describí el sistema.<br/><em>Detectamos las grietas.</em></h1>
        <p className="lede">Convertí arquitectura y flujos de datos en un mapa de amenazas priorizado, con controles concretos.</p>
        <form onSubmit={analyze}>
          <label>Nombre del sistema<input value={input.name} onChange={(e)=>update("name",e.target.value)} required minLength={2}/></label>
          <div className="field-row">
            <label>Superficie<select value={input.surface} onChange={(e)=>update("surface",e.target.value as SystemInput["surface"])}>{Object.entries(surfaceLabel).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
            <label>Clasificación<select value={input.dataClassification} onChange={(e)=>update("dataClassification",e.target.value as SystemInput["dataClassification"])}><option value="public">Pública</option><option value="internal">Interna</option><option value="confidential">Confidencial</option><option value="restricted">Restringida</option></select></label>
          </div>
          <label>Qué hace y quién lo usa<textarea value={input.description} onChange={(e)=>update("description",e.target.value)} required minLength={20} rows={4}/><span className="hint">Incluí actores, datos sensibles y acciones críticas.</span></label>
          <label>Componentes y límites de confianza<textarea value={input.components} onChange={(e)=>update("components",e.target.value)} required minLength={5} rows={3}/></label>
          <label>Método de autenticación<input value={input.authentication} onChange={(e)=>update("authentication",e.target.value)} required/></label>
          <label className="toggle-line"><span><b>Expuesto a Internet</b><small>Eleva la probabilidad de abuso externo</small></span><input type="checkbox" checked={input.internetExposed} onChange={(e)=>update("internetExposed",e.target.checked)}/></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="analyze-button" disabled={loading}>{loading ? <><span className="spinner"/>Modelando amenazas…</> : <>Ejecutar análisis <span>↗</span></>}</button>
          <p className="mode-note">Modo POC · análisis determinista local. Las credenciales nunca llegan al navegador.</p>
        </form>
      </aside>
      <section className="report-panel" aria-live="polite">
        <div className="report-head">
          <div><div className="eyebrow"><span>02</span> Informe priorizado</div><h2>{report.system.name}</h2></div>
          <div className={`score-ring ${report.posture}`}><strong>{report.score}</strong><span>/ 100</span></div>
        </div>
        <div className="summary-card"><span className="pulse-dot"/><div><b>Postura {report.posture === "critical" ? "crítica" : report.posture === "elevated" ? "elevada" : "moderada"}</b><p>{report.summary}</p></div></div>
        <div className="metrics">
          {(["critical","high","medium","low"] as const).map((key)=><button key={key} className={filter===key?"active":""} onClick={()=>setFilter(filter===key?"all":key)}><span className={`severity-dot ${key}`}/><strong>{counts[key]}</strong><small>{severityLabel[key]}</small></button>)}
        </div>
        <div className="report-meta"><span>{report.findings.length} hallazgos</span><span>STRIDE + OWASP</span><span>{new Date(report.createdAt).toLocaleDateString("es-AR")}</span></div>
        <div className="findings">
          {visible.map((finding,index)=><article className="finding" key={finding.id}>
            <div className="finding-index">{String(index+1).padStart(2,"0")}</div>
            <div className="finding-body">
              <div className="finding-title"><div><span className={`badge ${finding.severity}`}>{severityLabel[finding.severity]}</span><span className="stride">{finding.category}</span></div><b>Riesgo {finding.likelihood * finding.impact}/25</b></div>
              <h3>{finding.title}</h3><p>{finding.description}</p>
              <details><summary>Ver ruta de ataque y controles <span>＋</span></summary><div className="detail-grid"><div><h4>Ruta de ataque</h4><ol>{finding.attackPath.map((step)=><li key={step}>{step}</li>)}</ol></div><div><h4>Mitigaciones</h4><ul>{finding.mitigations.map((item)=><li key={item}>{item}</li>)}</ul><div className="control-list">{finding.controls.map((control)=><span key={control}>{control}</span>)}</div></div></div></details>
            </div>
          </article>)}
        </div>
        <footer className="report-footer"><div><span className="brand-mark small">T</span><p><b>Revisión Blue Team completada</b><br/>Hallazgos deduplicados y riesgo residual estimado.</p></div><button className="print-button" onClick={()=>window.print()}>Imprimir / PDF</button></footer>
      </section>
    </section>
  </main>;
}
