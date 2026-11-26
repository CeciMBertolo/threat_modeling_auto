# Vercel y Turso: sesiones y archivo disponibles

El proyecto propio `tm-auto-academic` usa Next.js en Vercel y Turso remoto para usuarios, sesiones, expedientes, etapas, revisiones y conocimiento. No comparte el despliegue original de Cecilia. La inferencia está pausada a pedido del responsable hasta elegir proveedor API; no requiere Ollama ni ejecutar modelos en el LXC.

## Variables privadas

| Variable                    | Configuración actual                                                        |
| --------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`              | URL TLS de Turso, configurada en el servidor                                |
| `DATABASE_AUTH_TOKEN`       | Token privado, nunca `NEXT_PUBLIC_`                                         |
| `ANALYSIS_ENABLED`          | `false`: rechaza nuevas ejecuciones sin dejar trabajos pendientes           |
| `WORKER_ENABLED`            | `false`; Vercel nunca inicia el worker persistente                          |
| `LLM_PROVIDER`, `LLM_MODEL` | Pendientes de elección; no determinan el login                              |
| `APP_ORIGIN`                | Omitida en Vercel: se valida el origen de la petición contra el URL servido |

Los adaptadores actuales aceptan Groq/OpenAI por API key y Ollama para desarrollo. Elegir proveedor y modelo compatible, configurar su clave privada y adaptar el ejecutor durable a los límites de Vercel son pasos previos a activar análisis. No basta con poner una clave y habilitar timers dentro de una función serverless.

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

`demo/rfcs/` contiene cinco documentos sintéticos de distintos negocios, sin datos personales. `scripts/seed-demos.ts` los agrega una sola vez por hash con una arquitectura de referencia escrita, identificada en pantalla y pendiente de confirmación. No agrega amenazas, tokens ni resultados simulados. Los resultados CPU históricos permanecen identificados con su modelo original; no se mezclan con métricas de un proveedor nuevo.

`scripts/import-history.ts` importa análisis, etapas y revisiones desde una copia SQLite consistente, únicamente si el destino está vacío. No migra sesiones antiguas.

`pnpm db:backup /ruta/privada/copia.sqlite` obtiene una lectura consistente de Turso y reconstruye una copia SQLite con chequeo de integridad. Contiene hashes y sesiones: guardarla con permisos 600 fuera de Git. Para rotar el token Turso, actualizar la variable privada en Vercel y redesplegar; actualizar también cualquier cliente administrativo que todavía use ese token. No pegar claves en issues ni commits.

Rollback: volver al despliegue Vercel anterior sin borrar Turso. Las migraciones son aditivas; no se elimina el historial para revertir una interfaz.
