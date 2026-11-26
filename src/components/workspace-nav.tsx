export function WorkspaceNav({ active }: { active: "cases" | "metrics" }) {
  return (
    <nav className="workspace-nav" aria-label="Vistas de la herramienta">
      <a href="/" aria-current={active === "cases" ? "page" : undefined}>
        Expedientes
      </a>
      <a
        href="/metrics"
        aria-current={active === "metrics" ? "page" : undefined}
      >
        Métricas generales
      </a>
    </nav>
  );
}
