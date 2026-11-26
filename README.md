# Threat Modeling Auto · Academic

Una PoC para convertir arquitectura documentada en amenazas STRIDE **discutidas y revisables**, inspirada en AgenticTM Pro y el RFC académico. El resultado es un borrador con evidencia, debate Red/Blue, síntesis, puntuación provisional y decisión humana.

> Perfil actual: Vercel Workflows + Groq para agentes y Turso para usuarios, sesiones, expedientes y métricas. No requiere Ollama ni un LXC. Los ensayos CPU históricos no demuestran precisión ni una mejora por debate: ver [mediciones y límites reales](docs/LAB_VALIDATION.md).

En los reportes completos, **Exportar CSV** abre una vista previa STRIDE antes de descargar. Incluye todas las candidatas (también descartadas y FP), las últimas revisiones, evidencia, fuentes y DREAD provisional. El archivo conserva la vista al abrirla, usa UTF-8 y protege las celdas contra fórmulas de planilla. JSON y Markdown siguen disponibles; la API admite `GET /api/analyses/:id/export?format=csv` con sesión autenticada.

## Probar el flujo

1. Iniciar sesión con un usuario activo de la base de datos.
2. Pegar arquitectura o subir Markdown/PDF con texto. Se incluye un ejemplo sintético.
3. Revisar y corregir la arquitectura extraída; confirmarla explícitamente.
4. Seguir el progreso real de STRIDE, Red/Blue (una o dos rondas) y síntesis.
5. Revisar un hallazgo con sus fragmentos y fuentes, corregir título, categoría o mitigación, registrar un motivo y exportar JSON o Markdown.

El proveedor y su API key se configuran sólo en el servidor. Los documentos de `evaluation/development/` son casos ficticios de desarrollo para corridas reales por API, no una evaluación ciega. Pasan por extracción y confirmación, sin arquitecturas o hallazgos precargados.

Desde una arquitectura confirmada se puede crear otra ejecución A/B/C sin repetir extracción ni copiar hallazgos; cada una conserva su análisis de origen. Para comparar resultados hay que mantener también modelo, prompts y corpus fijos.

El historial y los trabajos sobreviven a recargas. Tras un reinicio, los trabajos activos quedan interrumpidos y requieren reanudación explícita; las etapas correctas se reutilizan si coinciden modelo, prompts, corpus y arquitectura.

## Desarrollo local

Node **24.22.3**, pnpm **12.23.0**. Dependencias fijadas en lockfile.

```sh
cp .env.example .env.local
pnpm install --frozen-lockfile
chmod 600 .env.local
# Provisionar usuarios por stdin JSON (ver docs/DEPLOYMENT.md).
pnpm dev
```

Los usuarios se provisionan con `scripts/manage-users.ts`, usando scrypt con salt aleatorio por cuenta. No existen credenciales predeterminadas ni un login de respaldo por variables de entorno. El espacio de trabajo es compartido por sus usuarios autorizados. El script de provisión invalida las sesiones anteriores al cambiar una contraseña.

En Vercel se requiere `DATABASE_URL=libsql://...` y `DATABASE_AUTH_TOKEN`: sesiones, trabajos, revisiones y corpus viven en Turso. Para desarrollo también se admite `DATABASE_URL=file:./data/academic.sqlite`. Los esquemas se inicializan de forma idempotente. Vercel Workflows ejecuta cada fase fuera de la petición HTTP del usuario; una concesión de ejecución evita duplicar trabajo o guardar respuestas de ejecuciones reemplazadas. Ver [operación y despliegue](docs/DEPLOYMENT.md).

## Qué hace cada estrategia

| Estrategia             | Etapas después de la extracción común                          |
| ---------------------- | -------------------------------------------------------------- |
| A · Generación directa | STRIDE, sin debate ni síntesis por modelo                      |
| B · STRIDE + síntesis  | STRIDE, deduplicación y síntesis                               |
| C · Debate             | STRIDE, deduplicación, Red/Blue de una o dos rondas y síntesis |

DREAD es la media calculada de cinco dimensiones propuestas por el modelo, en escala 0–10; no una probabilidad, pérdida financiera ni certificación. No se simulan amenazas o tokens cuando falla el proveedor. Un resultado vacío tampoco demuestra ausencia de riesgo.

## Conocimiento y métricas

Corpus pequeño, público y versionado: OWASP Cheat Sheets, NIST SP 800-30 / 800-53 y Microsoft STRIDE. SQLite FTS5/BM25 recupera hasta tres fragmentos, sin fuentes arbitrarias por defecto. Los IDs, URLs, secciones, fechas y hashes acompañan el reporte. El corpus contiene paráfrasis curadas, no una copia de documentación privada.

Cada intento guarda duración, proveedor, modelo y tokens informados. Si el proveedor no devuelve consumo, queda desconocido. Se eliminaron las estimaciones monetarias ficticias de la PoC original. El perfil local no factura API y no mide costo eléctrico.

`/metrics` muestra métricas generales de todos los intentos, por modelo y por caso. El escenario acordado de 8 h por jornada, 2–5 días manuales, 2–3 TM por sprint y 2 h humanas con la herramienta proyecta **14–38 h por TM y 28–114 h por sprint**. Los supuestos son editables y persistidos; no son ahorro humano medido. Las repeticiones del mismo documento no multiplican el impacto.

El botón **FP** prepara un rechazo por falso positivo; exige motivo y guardar la revisión. La métrica usa la última etiqueta por hallazgo, separa revisión humana de evaluación automática Codex y deja las candidatas pendientes fuera del denominador de precisión. Ver [definiciones y límites](docs/METRICS.md).

## Validación y defensa

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm audit
pnpm db:backup /ruta/privada/backup.sqlite
pnpm evaluate report.json labels.json metrics.json
```

- [Diseño, flujo y DER](docs/ARCHITECTURE.md)
- [Vercel, Turso, usuarios y configuración de ejecución](docs/DEPLOYMENT.md)
- [Tokens, tiempos, FP e impacto proyectado](docs/METRICS.md)
- [Guion de defensa y protocolo de evaluación](docs/DEFENSE.md)
- [Resultados reales y limitaciones del modelo CPU](docs/LAB_VALIDATION.md)
- [Diez iteraciones y evidencias](docs/ITERATIONS.md)
- [Auditoría de dependencias](docs/evidence/dependency-audit.json)

Las pruebas con un proveedor inyectado verifican contratos y topología, no calidad de la IA. La prueba real del laboratorio se informa por separado. Las 27 corridas y el etiquetado ciego propuestos por el RFC requieren evaluación humana; no se presentan metas como resultados.

## Operación y límites

El proyecto Vercel se despliega en una cuenta propia, separado del despliegue original. Las claves sólo viven en variables privadas del servidor. `EXECUTION_MODE=workflow` usa el backend durable de Vercel. `ANALYSIS_ENABLED=false` permite pausar nuevas ejecuciones conservando sesión, historial, revisión y exportación. El worker de timers queda deshabilitado. No hay inferencia en el LXC ni dependencia de Ollama.

Máximo 4 MB en Vercel (5 MB en servidor persistente), 10 páginas de PDF con texto, 30.000 caracteres extraídos, un análisis activo y tres plazas totales entre cola y ejecución. No hay OCR, ejecución de herramientas, navegación de enlaces subidos ni pentesting. El límite de consumo y los errores son visibles. Ver [diseño](docs/ARCHITECTURE.md) para las diferencias deliberadas respecto del RFC y sus límites de seguridad.
