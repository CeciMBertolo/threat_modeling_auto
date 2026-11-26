/** An illustrative trust-boundary drawing, not a scan or an analysis result. */
export function TraceMap({ compact = false }: { compact?: boolean }) {
  return (
    <figure className={`trace-map ${compact ? "compact" : ""}`}>
      <svg
        viewBox="0 0 660 390"
        role="img"
        aria-labelledby={compact ? "trace-small-title" : "trace-title"}
      >
        <title id={compact ? "trace-small-title" : "trace-title"}>
          Ejemplo ilustrativo: una ruta de ataque atraviesa el límite de
          confianza entre un cliente y una API.
        </title>
        <defs>
          <pattern
            id={compact ? "trace-grid-small" : "trace-grid"}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="currentColor"
              strokeWidth=".5"
            />
          </pattern>
          <marker
            id={compact ? "trace-head-small" : "trace-head"}
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path
              d="M0 0 8 4 0 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </marker>
        </defs>
        <rect
          width="660"
          height="390"
          fill={`url(#${compact ? "trace-grid-small" : "trace-grid"})`}
          opacity=".2"
        />
        <g className="trace-base">
          <path d="M20 30h25M32 18v25M615 30h25M628 18v25M20 360h25M32 347v25M615 360h25M628 347v25" />
          <rect x="69" y="147" width="128" height="89" rx="3" />
          <path d="M69 167h128M80 157h3m7 0h3m7 0h3M90 185h76m-76 12h48m-48 12h60" />
          <rect x="288" y="147" width="112" height="89" rx="3" />
          <path d="M303 162h82m-82 15h82m-82 15h82M310 211h4m12 0h4m12 0h4" />
          <ellipse cx="536" cy="162" rx="47" ry="15" />
          <path d="M489 162v61c0 20 94 20 94 0v-61m-94 30c0 20 94 20 94 0" />
          <path d="M197 191h91m112 0h89" className="trace-flow" />
        </g>
        <path className="trace-boundary" d="M251 66v257" />
        <g className="trace-labels">
          <text x="69" y="260">
            CLIENTE
          </text>
          <text x="288" y="260">
            API
          </text>
          <text x="489" y="260">
            DATOS
          </text>
          <text x="270" y="61" className="trace-small">
            LÍMITE DE CONFIANZA
          </text>
          <text x="69" y="93" className="trace-small">
            SUPERFICIE DE ATAQUE
          </text>
          <text x="69" y="111" className="trace-hand">
            ¿qué puede cruzar por acá?
          </text>
        </g>
        <g className="trace-attack">
          <path
            d="M134 135c0-60 210-60 210 0"
            markerEnd={`url(#${compact ? "trace-head-small" : "trace-head"})`}
          />
          <circle cx="251" cy="91" r="23" />
          <path d="m235 106 32-30M243 323h16m-8-8v16" />
          <text x="308" y="319">
            SEGUÍ EL RASTRO.
          </text>
        </g>
      </svg>
      <figcaption>
        Esquema ilustrativo · flujos y límites de confianza
      </figcaption>
    </figure>
  );
}
