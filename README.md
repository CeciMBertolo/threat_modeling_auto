# Threat Modeling Auto · Academic

Una PoC para convertir arquitectura documentada en amenazas STRIDE **discutidas y revisables**, inspirada en AgenticTM Pro y el RFC académico. El resultado es un borrador con evidencia, debate Red/Blue, síntesis, puntuación provisional y decisión humana.

> Estado del ensayo local: el flujo completo funciona, pero los modelos CPU probados repitieron falsos positivos. No se ha demostrado precisión ni una mejora por debate. Ver [mediciones y límites reales](docs/LAB_VALIDATION.md).

## Probar el flujo

1. Iniciar sesión con el operador configurado.
2. Pegar arquitectura o subir Markdown/PDF con texto. Se incluye un ejemplo sintético.
3. Revisar y corregir la arquitectura extraída; confirmarla explícitamente.
4. Seguir el progreso real de STRIDE, Red/Blue (una o dos rondas) y síntesis.
5. Revisar un hallazgo con sus fragmentos y fuentes, corregir título, categoría o mitigación, registrar un motivo y exportar JSON o Markdown.

Desde una arquitectura confirmada se puede crear otra ejecución A/B/C sin repetir extracción ni copiar hallazgos; cada una conserva su análisis de origen. Para comparar resultados hay que mantener también modelo, prompts y corpus fijos.

El historial y los trabajos sobreviven a recargas. Tras un reinicio, los trabajos activos quedan interrumpidos y requieren reanudación explícita; las etapas correctas se reutilizan si coinciden modelo, prompts, corpus y arquitectura.

## Desarrollo local

Node **24.22.3**, pnpm **12.23.0**. Dependencias fijadas en lockfile.

```sh
cp .env.example .env.local
pnpm install --frozen-lockfile
# Ingresar la contraseña por stdin; guardar el hash en ADMIN_PASSWORD_HASH.
read -s tm_password
printf '%s' "$tm_password" | node scripts/setup-auth.mjs >> .env.local
unset tm_password
chmod 600 .env.local
pnpm dev
```

Configurar un modelo existente en Ollama o seleccionar `LLM_PROVIDER=groq` / `openai` con su clave privada y `LLM_MODEL`. El perfil de laboratorio usa `qwen3:1.7b` para mostrar el flujo en CPU; su precisión exige revisión. El login de la demo solicitada es `admin@admin.com` y contraseña `admin`; la contraseña se almacena como scrypt, nunca en el frontend.

SQLite se crea automáticamente en `DATABASE_URL=file:./data/academic.sqlite`. No requiere Turso, PostgreSQL ni acceso cloud para persistir. Un único proceso Node ejecuta una llamada a la vez; se necesita disco persistente y no se admite serverless efímero ni múltiples réplicas.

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
- [Guion de defensa y protocolo de evaluación](docs/DEFENSE.md)
- [Resultados reales y limitaciones del modelo CPU](docs/LAB_VALIDATION.md)
- [Diez iteraciones y evidencias](docs/ITERATIONS.md)
- [Auditoría de dependencias](docs/evidence/dependency-audit.json)

Las pruebas con un proveedor inyectado verifican contratos y topología, no calidad de la IA. La prueba real del laboratorio se informa por separado. Las 27 corridas y el etiquetado ciego propuestos por el RFC requieren evaluación humana; no se presentan metas como resultados.

## Operación y límites

`deploy/tm-academic.service` es el ejemplo systemd para el LXC: proceso sin root, SQLite fuera del checkout y secretos en un archivo privado. La instalación anterior de Pro y su PostgreSQL no se reemplazan. Ollama permanece en loopback; sólo el frontend se sirve mediante HTTPS.

Máximo 5 MB, 10 páginas de PDF con texto, 30.000 caracteres extraídos, un análisis activo y tres plazas totales entre cola y ejecución. No hay OCR, ejecución de herramientas, navegación de enlaces subidos ni pentesting. El perfil CPU aumenta los plazos del RFC a 15 minutos por llamada y una hora por ejecución; el límite de consumo y los errores son visibles. Ver [diseño](docs/ARCHITECTURE.md) para las diferencias deliberadas respecto del RFC y sus límites de seguridad.
