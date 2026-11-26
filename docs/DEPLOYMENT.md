# Vercel Workflows, Groq y Turso

El proyecto propio `tm-auto-academic` usa Next.js y Workflow SDK en Vercel, Groq para los agentes y Turso remoto para usuarios, sesiones, expedientes, etapas, revisiones, métricas y conocimiento. No comparte el despliegue original de Cecilia. No requiere Ollama ni ejecutar modelos en el LXC.

## Variables privadas

| Variable                    | Configuración actual                                                        |
| --------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`              | URL TLS de Turso, configurada en el servidor                                |
| `DATABASE_AUTH_TOKEN`       | Token privado, nunca `NEXT_PUBLIC_`                                         |
| `ANALYSIS_ENABLED`          | `true`; `false` pausa nuevas ejecuciones sin afectar sesiones               |
| `EXECUTION_MODE`            | `workflow`; backend durable de Vercel                                       |
| `WORKER_ENABLED`            | `false`; Vercel nunca inicia el worker persistente                          |
| `LLM_PROVIDER`, `LLM_MODEL` | `groq`, `openai/gpt-oss-120b`                                               |
| `GROQ_API_KEY`              | Clave privada del servidor, sensible en Vercel                              |
| `APP_ORIGIN`                | Omitida en Vercel: se valida el origen de la petición contra el URL servido |

El SDK registra handlers internos aislados por Vercel Queues y usa la identidad del despliegue, sin SSH ni servidor del laboratorio. Fluid Compute debe estar activo. Se utiliza `withWorkflow` en Next y `WORKFLOW_SEQUENTIAL_REPLAYS=1`. Ver [backend oficial](https://workflow-sdk.dev/worlds/vercel) e [integración Next](https://workflow-sdk.dev/docs/getting-started/next).

Cada fase de extracción o análisis se ejecuta como paso durable. La confirmación inicia la siguiente fase. La base reclama exclusivamente el ID y token asignados: una respuesta de una ejecución reemplazada no puede finalizar la nueva. El índice de ejecución única evita llamadas simultáneas entre expedientes. La espera por cola usa `sleep` durable; cerrar Chrome no detiene un trabajo enviado.

Cada activación hace como máximo una nueva llamada de agente; el grafo retoma sus checkpoints en la siguiente. Las esperas de cuota ocurren fuera del paso Node mediante `sleep` durable, por lo que no agotan el límite de una función. La interfaz muestra el plan completo, la etapa actual, la espera y las salidas registradas.

## Protección de cuota de Groq

El perfil de la cuenta observado es 8.000 TPM. La aplicación usa reservas compartidas en Turso: máximo 6.800 tokens estimados por llamada y 150.000 reservados en una ventana móvil de 24 horas. Se estima el prompt con `o200k_base`, 12 % de margen y espacio de framing; la salida máxima se ajusta al remanente. Si el contexto no cabe con una salida suficiente, se rechaza antes de llamar a Groq.

Una reserva atómica impide que dos procesos consuman el mismo turno. Tras una respuesta se dejan 75 s antes de otra llamada; si la finalización no se confirma queda una reserva conservadora de 120 s. Las reservas se conservan aunque se borre el análisis, para que limpiar el historial no reinicie la cuota. El consumo real informado y la capacidad estimada reservada son conceptos distintos.

Si el proveedor igualmente devuelve 429, se conserva su espera y la ejecución pasa a espera durable, sin tratarlo como un fallo de razonamiento. Las cuotas diarias pueden requerir esperar su renovación. Los límites de Groq son por organización: otras aplicaciones o cambios del proveedor pueden consumir capacidad fuera de esta base. La protección local limita esta herramienta y responde a esas señales, no garantiza la disponibilidad de una organización compartida. Ver [límites y headers oficiales](https://console.groq.com/docs/rate-limits).

El pipeline conserva dos intentos por etapa, checkpoints y límites de consumo. El paso que contiene el pipeline no se reintenta automáticamente para evitar duplicar llamadas facturables tras un fallo ambiguo; una interrupción queda visible y se puede reanudar explícitamente. El perfil Groq limita cada llamada a 45 s y cada fase a 240 s, con 60.000 tokens presupuestados (90.000 para dos rondas), incluidos esquemas y reservas conservadoras por reintentos. Los consumos ausentes no se sustituyen por resultados. Groq utiliza JSON Schema de mejor esfuerzo, validación Zod y reglas de evidencia: [Structured Outputs](https://console.groq.com/docs/structured-outputs).

## Usuarios y esquema

`scripts/manage-users.ts` recibe por stdin una línea JSON con una lista de `{username,password}`. Ejecutarlo con Node 24 y las variables privadas cargadas:

```sh
node --env-file=.env.local --import tsx scripts/manage-users.ts < /ruta/privada/usuarios.json
```

El archivo de entrada debe tener permisos 600, fuera del repo publicado. El script sólo informa nombres y algoritmo; genera un salt aleatorio y hash scrypt por usuario, y revoca sus sesiones previas al rotar contraseña. No existe usuario de respaldo en el código. Las cuentas `bertoloceci` y `brahianpdev` se provisionaron por este mecanismo.

El acceso inicial a la DB crea tablas e índices de forma idempotente. La migración de sesiones añade `user_id` a bases anteriores; los tokens sin usuario no autorizan. Turso conserva FTS5/BM25, claves foráneas e índice de una ejecución activa. No se envían PRAGMA exclusivos del archivo local a Turso.

## Publicación y comprobaciones

```sh
pnpm format:check
pnpm check
pnpm audit --audit-level=low
pnpm build
# Pushear la rama revisada y esperar Checks en GitHub.
vercel deploy --prod --yes --scope brahianpdevs-projects
```

El build de Vercel repite formato, tipado, tests y auditoría. El harness de tests retira credenciales y la URL de producción antes de ejecutar pruebas aisladas. GitHub Actions no recibe secretos del laboratorio ni despliega por SSH.

Para verificar un despliegue con las dos cuentas de prueba y las variables Turso cargadas:

```sh
node --env-file=.env.local --import tsx scripts/verify-deployment.ts https://TU-PROYECTO.vercel.app < /ruta/privada/usuarios.json
```

La verificación comprueba login, cookie, sesión, acceso autenticado, CSRF, revocación, independencia de ambas sesiones y esquema remoto. Sólo cierra las sesiones que ella crea; no cambia contraseñas ni borra expedientes.

## Datos de demostración y respaldo

`evaluation/development/` contiene tres documentos ficticios para ejecutar el flujo real por API. No son un conjunto reservado ni una prueba ciega. No existe un seed de arquitecturas o resultados. Los casos precargados anteriores se respaldaron antes de retirarlos del historial; las ejecuciones nuevas conservan llamadas, tokens, tiempos, debate y revisiones con su método de evaluación.

`scripts/import-history.ts` importa análisis, etapas y revisiones desde una copia SQLite consistente, únicamente si el destino está vacío. No migra sesiones antiguas.

`pnpm db:backup /ruta/privada/copia.sqlite` obtiene una lectura consistente de Turso y reconstruye una copia SQLite con chequeo de integridad. Contiene hashes y sesiones: guardarla con permisos 600 fuera de Git. Para rotar el token Turso, actualizar la variable privada en Vercel y redesplegar; actualizar también cualquier cliente administrativo que todavía use ese token. No pegar claves en issues ni commits.

Rollback: volver al despliegue Vercel anterior sin borrar Turso. Las migraciones son aditivas; no se elimina el historial para revertir una interfaz.
