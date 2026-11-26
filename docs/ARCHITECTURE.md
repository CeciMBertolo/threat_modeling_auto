# TM Auto académico: diseño implementado

Next.js, Vercel Workflows, Groq y libSQL/Turso separan documentación, decisiones de agentes y revisión. AgenticTM Pro aporta los roles y las reglas de trazabilidad. Los agentes se ejecutan por API, sin Ollama ni inferencia en el LXC. SQLite local se conserva para desarrollo.

```mermaid
flowchart TD
  I[Texto / Markdown / PDF con texto] --> V[Validación y fragmentos con IDs]
  V --> P[Architecture Parser · LLM]
  P --> H[Confirmación y corrección humana]
  H --> R[Recuperación FTS5 / BM25 · corpus versionado]
  R --> S[STRIDE Analyst · LLM]
  S --> D[Deduplicación exacta · código]
  D --> X{Estrategia}
  X -->|A| F[Persistencia y revisión humana]
  X -->|B| Y[Síntesis · LLM]
  X -->|C| RED[Red Team · LLM]
  RED --> BLUE[Blue Team · LLM]
  BLUE -->|1 o 2 rondas acotadas| Y
  Y --> Q[DREAD calculado · código]
  Q --> F
  F --> E[Exportación JSON / Markdown]
  DB[(SQLite · trabajos, etapas, revisiones, fuentes)] --- P
  DB --- S
  DB --- F
```

A extrae arquitectura igual que las otras estrategias y luego hace una sola generación de amenazas; B agrega síntesis; C agrega debate. La extracción común se incluye en la telemetría. La opción de dos rondas amplía el RFC; no constituye un ciclo autónomo.

## Responsabilidades

| Carpeta                 | Responsabilidad                                          |
| ----------------------- | -------------------------------------------------------- |
| src/app                 | Pantallas y rutas HTTP autenticadas                      |
| src/shared              | Contratos Zod y puntuación pura compartida               |
| src/server/pipeline     | Grafo LangGraph, prompts, ejecución y cancelación        |
| src/server/repositories | libSQL/Turso o SQLite local, transacciones y checkpoints |
| src/server/llm          | Adaptadores HTTP Ollama/Groq/OpenAI                      |
| src/server/knowledge    | Recuperación local, hashes y procedencia                 |
| src/server/domain       | Evidencia, deduplicación y exportación                   |
| src/knowledge/curated   | Paráfrasis curadas de fuentes públicas                   |
| tests                   | Pruebas con proveedor inyectado exclusivamente en tests  |

## Persistencia

```mermaid
erDiagram
  ANALYSES ||--o{ STEPS : conserva
  ANALYSES ||--o{ REVIEWS : registra
  ANALYSES ||--o| EXECUTION_LEASES : asigna
  USERS ||--o{ SESSIONS : autentica
  USERS {
    text id PK
    text username UK
    text password_hash
    int active
  }
  ANALYSES {
    text id PK
    text status
    text phase
    json payload
    datetime created_at
    datetime updated_at
  }
  STEPS {
    text analysis_id FK
    text name PK
    int attempt PK
    text status
    json output
    json usage
    text fingerprint
  }
  REVIEWS {
    int id PK
    text analysis_id FK
    text threat_id
    json payload
  }
  KNOWLEDGE {
    text id PK
    json payload
  }
  SESSIONS {
    text token_hash PK
    int expires_at
    text user_id FK
  }
  WORKER_STATE {
    text id PK
    int last_seen_at
  }
  EXECUTION_LEASES {
    text analysis_id PK
    text token
    int updated_at
  }
  METRICS_SETTINGS {
    text id PK
    json payload
    text updated_by FK
    datetime updated_at
  }
```

Los componentes, fragmentos y resultados se validan con Zod y se conservan en el agregado Analysis. Las salidas originales de los agentes permanecen en Steps; Reviews añade decisiones y el autor autenticado sin sobrescribirlas. Knowledge FTS5 indexa el corpus con BM25. Se utiliza libSQL con SQL parametrizado en lugar del ORM Drizzle propuesto en el RFC. Vercel exige Turso y rechaza SQLite en su filesystem efímero. El desarrollo admite un archivo SQLite persistente.

Una sentencia UPDATE atómica reclama trabajos y un índice único permite un solo estado running. La cola admite tres trabajos en total entre espera y ejecución. Cada etapa guarda su salida validada con huella de modelo, corpus, prompts, entrada, configuración y versión de arquitectura. Un reinicio del worker transforma running en interrupted; sólo se reanuda bajo orden explícita. Un checkpoint evita repetir una etapa correcta, aunque el proveedor puede haber consumido tokens antes de un fallo de red sin devolver telemetría.

La cancelación actualiza el estado antes de abortar HTTP. El ejecutor durable comprueba estado y token de concesión; las escrituras de una ejecución reemplazada se rechazan. Vercel Workflows coordina la cola y ejecuta cada fase con el grafo LangGraph existente dentro de un paso Node. Un fallo queda registrado; la reanudación usa checkpoints sin reiniciar presupuestos. El worker de timers no se inicia en Vercel. Con análisis deshabilitado, nuevas ejecuciones se rechazan antes de encolarlas; lectura, exportación y revisión siguen funcionando.

Las métricas agregan todo el registro de etapas, incluidos reintentos. Las últimas etiquetas por hallazgo separan revisión humana de Codex de desarrollo. Los supuestos de impacto se guardan en `metrics_settings`; ver [definiciones](METRICS.md). Las proyecciones no son tiempos humanos cronometrados ni evidencia de calidad equivalente.

## Conocimiento y evidencia

El corpus incluye once fragmentos curados OWASP, NIST SP 800-30, NIST SP 800-53 y Microsoft STRIDE. Son paráfrasis breves con URL, sección, fecha, versión y SHA-256. Se recuperan hasta tres, con 3.000 caracteres de texto como máximo; no se completa con fuentes arbitrarias cuando la búsqueda queda vacía. Las URLs se eligen al mantener el corpus y nunca a partir de una subida.

Se valida que los IDs citados existan y hayan sido recuperados. Eso garantiza integridad referencial, **no veracidad semántica**: la confirmación humana debe comprobar que el fragmento realmente sustenta la afirmación. FTS5 es léxico, no un buscador semántico; el vocabulario bilingüe ayuda pero no elimina ese límite.

## Seguridad concreta

Sesiones aleatorias de ocho horas guardadas mediante SHA-256 y asociadas a un usuario activo; contraseñas scrypt con salt individual; cookie HttpOnly/SameSite Strict/Secure en producción; comprobación Origin en mutaciones; límites por cuenta y globales. Logout revoca el token en la base antes de confirmar el cierre. Las sesiones sin usuario de la versión anterior no autorizan. Los documentos, revisiones y exportaciones requieren sesión. Tamaños y formatos se validan del lado servidor y no se descarga ningún enlace del documento. React escapa texto; no se renderiza HTML del modelo ni se ejecutan herramientas.

Las cuentas acceden a un espacio compartido: no hay separación multi-tenant. Las credenciales solicitadas son de demostración y no se incluyen en el repositorio. El corpus y el reporte no certifican cumplimiento. Las defensas de prompt injection reducen exposición; no demuestran prevención absoluta.

## Límites del perfil local

Hasta 30.000 caracteres, PDF hasta diez páginas y 5 MB, sin OCR. Cinco candidatas solicitadas (contrato hasta doce), dos intentos por etapa, 16 llamadas por ejecución y presupuesto orientativo de 30.000 tokens (50.000 al seleccionar dos rondas, extensión explícita del RFC). Se frena antes de otra llamada cuando la estimación supera el remanente; los contadores ausentes no se presentan como cero en la UI y se presupuestan de forma conservadora para el límite de consumo. El perfil CPU admite 15 minutos por llamada y una hora por ejecución, por encima de los plazos exploratorios del RFC. Ese ajuste operativo **no demuestra que la meta académica de cinco minutos esté cumplida**.

Los errores no generan amenazas de reemplazo. Un resultado vacío no se presenta como sistema seguro. DREAD se calcula como media de cinco enteros 0–10, con bandas orientativas: 8 crítico, 6 alto, 4 medio y el resto bajo. No se inventan pérdidas monetarias ni facturación de API.
