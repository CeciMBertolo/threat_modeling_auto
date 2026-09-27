# Threat Modeling Auto

POC full-stack para convertir un RFC de arquitectura en un threat model priorizado. Incluye pipeline Red Team / Blue Team mediante LangChain y Groq, repositorio Turso, conocimiento OWASP local y reporte imprimible.

El home acepta únicamente el RFC del sistema en PDF o Markdown. El archivo se valida y procesa en el servidor, con un límite de 5 MB; desde su contenido se infieren de forma determinista el sistema, la superficie, la sensibilidad de datos, la autenticación y los componentes antes de ejecutar los agentes.

Antes de invocar un modelo, una compuerta determinista exige señales suficientes de arquitectura, actores, datos, interfaces o controles. Los documentos irrelevantes se rechazan sin consumir tokens. Una segunda validación bloquea patrones de prompt injection y los agentes reciben instrucciones explícitas para tratar el RFC como datos no confiables y fundamentar cada hallazgo en evidencia del documento.

## Desarrollo

1. Use Node 24.21.0 y pnpm 12.6.0.
2. Copie `.env.example` a `.env.local`.
3. Ejecute `pnpm install` y `pnpm dev`.

Para el pipeline real configure `GROQ_API_KEY`, `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`. El modelo recomendado y predeterminado es `openai/gpt-oss-120b` en Groq, con `THREAT_MODEL_PROVIDER=groq` y `THREAT_MODEL_DEMO_MODE=false`. OpenAI queda disponible como proveedor alternativo.

## Por qué importa para el negocio

El modelado de amenazas convierte decisiones de arquitectura en decisiones de riesgo comprensibles antes de que un incidente las vuelva urgentes y costosas. Permite descubrir rutas de ataque cuando todavía es barato corregirlas, priorizar inversiones según probabilidad e impacto y vincular cada riesgo con un control verificable. Para la empresa esto reduce retrabajo, interrupciones, exposición regulatoria y daño reputacional; también mejora la calidad de las conversaciones entre producto, ingeniería, seguridad, auditoría y liderazgo.

La salud de riesgo deja de ser una percepción aislada y pasa a ser una señal operativa: el informe clasifica severidad, calcula una postura agregada, registra evidencia y estima riesgo residual después de las mitigaciones. Repetir el análisis cuando cambia el RFC permite observar si la superficie de ataque crece, si los controles reducen exposición y dónde existe deuda de seguridad. El puntaje no reemplaza el juicio profesional, pero sí ofrece una base consistente para priorizar presupuesto, definir responsables y aceptar o tratar riesgos con trazabilidad.

## Flujo operativo

```mermaid
flowchart LR
    A[Arquitectura y decisión de negocio] --> B[RFC en PDF o Markdown]
    B --> C[Validación y extracción segura]
    C --> D[Contexto técnico inferido]
    D --> E[Agente Red Team]
    E --> F[Agente Blue Team]
    F --> G[Validación y priorización]
    G --> H[(Turso)]
    G --> I[Informe de amenazas]
    I --> J[Backlog de mitigaciones]
    J --> K[Decisión: tratar, transferir o aceptar]
    K --> A
```

## Flujo de datos

```mermaid
flowchart TB
    U[Usuario autorizado] -->|RFC, máximo 5 MB| W[Next.js Home]
    W -->|multipart/form-data| API[Route Handler /api/threat-models]
    API --> V{Tipo y contenido válidos}
    V -->|No| ERR[Error seguro sin filtrar secretos]
    V -->|Sí| P[Parser PDF o Markdown]
    P --> S[SystemModelService]
    S -->|Contexto + conocimiento OWASP| RT[Red Team en Groq]
    RT -->|Hallazgos estructurados| BT[Blue Team en Groq]
    BT -->|Mitigaciones y riesgo residual| O[Orquestador]
    O -->|Estado, ejecución y hallazgos| DB[(Turso)]
    O -->|Informe validado| W
    SECRETS[Variables de entorno de Vercel] -.->|Solo servidor| API
```

Los secretos de Groq y Turso permanecen del lado del servidor. El navegador únicamente envía el archivo y recibe el informe validado.

## Secuencia del análisis

```mermaid
sequenceDiagram
    autonumber
    actor Usuario
    participant UI as Home
    participant API as API Next.js
    participant Parser as Parser RFC
    participant Red as Red Team
    participant Blue as Blue Team
    participant DB as Turso

    Usuario->>UI: Selecciona PDF o Markdown
    UI->>API: POST multipart con RFC
    API->>Parser: Validar y extraer texto
    Parser-->>API: Documento normalizado
    API->>API: Inferir sistema y superficie
    API->>DB: Crear ejecución
    API->>Red: Contexto + referencias OWASP
    Red-->>API: Amenazas y rutas de ataque
    API->>Blue: Hallazgos Red Team
    Blue-->>API: Controles y riesgo residual
    API->>API: Deduplicar, puntuar y validar
    API->>DB: Persistir informe final
    API-->>UI: Informe priorizado
    UI-->>Usuario: Riesgos, evidencia y mitigaciones
```

## Lectura de la salud de riesgo

- **Crítico:** existe una combinación inmediata de alta probabilidad e impacto; requiere tratamiento ejecutivo y técnico urgente.
- **Elevado:** hay rutas de ataque relevantes sin cobertura suficiente; debe incorporarse al backlog prioritario y tener responsable.
- **Moderado:** los controles reducen la exposición, pero quedan supuestos o riesgos residuales que deben monitorearse.
- **Controlado:** no significa ausencia de riesgo; indica que la exposición conocida cuenta con controles verificables y seguimiento.

La tendencia entre análisis es más importante que un valor aislado: una organización saludable reduce hallazgos críticos, acorta el tiempo de remediación y documenta explícitamente el riesgo residual aceptado.

## Dashboard y trazabilidad

El dashboard consulta Turso y muestra la cantidad de threat models completados, amenazas persistidas, costo aproximado de IA e impacto monetario expuesto. Las ejecuciones fallidas se conservan para diagnóstico y pueden archivarse desde la interfaz sin borrarlas, preservando la auditoría.

El costo de IA se estima con los tokens de entrada/salida y las tarifas configuradas para GPT-OSS 120B en Groq. El impacto monetario utiliza una heurística determinista por severidad, probabilidad e impacto. Ambas cifras se presentan como aproximaciones para comparar tendencias y priorizar; no sustituyen datos financieros, telemetría real de facturación ni un análisis cuantitativo de riesgo como FAIR.
