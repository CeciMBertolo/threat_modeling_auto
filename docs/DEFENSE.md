# Guion y evaluación para la defensa

Mostrar una arquitectura sintética, la corrección humana y una amenaza con evidencia es más útil que afirmar que varios agentes garantizan calidad.

1. Explicar los límites y activos del caso `tests/fixtures/orders.md`.
2. Mostrar la extracción, sus preguntas y la confirmación humana antes del análisis.
3. Abrir un hallazgo: escenario, prerrequisitos, componente y fragmento D citado.
4. Abrir Debate: Red cuestiona plausibilidad; Blue diferencia controles existentes y propuestas; síntesis conserva la decisión y su motivo.
5. Corregir título, categoría o mitigación; confirmar o rechazar con un motivo. Exportar JSON/Markdown y mostrar que la revisión queda registrada.
6. Mostrar tiempos y tokens reales, un fallo/reintento y el checkpoint; reconocer límites del modelo pequeño.

## Qué se puede defender

Roles especializados con contratos, proceso finito, trazabilidad de entradas y fuentes, control humano, decisiones persistidas y medición del costo técnico. El mismo modelo representa varios roles: no son revisores independientes. No se ejecutan ataques ni se verifica explotación real.

## Evaluación pendiente de realizar por revisores

El RFC propone 27 ejecuciones: tres arquitecturas reservadas × tres estrategias × tres repeticiones. Alternar el orden, fijar modelo, corpus y arquitectura, y evaluar a ciegas con referencias anotadas antes de ajustar prompts. No usar el ejemplo de desarrollo como caso reservado.

`pnpm evaluate report.json labels.json output.json` calcula precisión, cobertura, consumo y tiempos a partir de **etiquetado humano**, con emparejamiento uno a uno. Ejemplo de etiquetas:

```json
{
  "analysisId": "ID_REAL",
  "referenceIds": ["REF1"],
  "matches": [{ "threatId": "T1", "referenceId": "REF1" }],
  "validExtraIds": [],
  "actionableIds": ["T1"]
}
```

Las amenazas válidas fuera de referencia requieren adjudicación y actualización de la referencia para todas las estrategias. La aceptación del operador no es precisión experimental. Las métricas sin denominador son null. Reportar fallos, JSON inválido, ausencias de telemetría y amenazas perdidas. Las metas del RFC no son resultados de esta entrega ni demuestran superioridad general.

## Riesgos y alternativas

- El modelo pequeño puede omitir riesgos, citar fragmentos poco pertinentes y compartir sesgos entre roles.
- Dos rondas agregan costo y tiempo; comparar contra una ronda y contra B antes de afirmar que aportan valor.
- La búsqueda léxica puede recuperar fuentes de forma imperfecta; revisar y ampliar el corpus según evaluación reservada.
- Un proveedor cloud permite probar modelos más capaces con la misma topología y contratos; comparar sin mezclar resultados.
- PASTA, árboles de ataque, SQS, gobierno empresarial y múltiples tenants quedan fuera del alcance académico documentado.

## Restauración

Crear copia consistente con `pnpm db:backup /ruta/privada/backup.sqlite`. El comando verifica integrity_check. Con el servicio detenido, copiar esa base a una ruta nueva, cambiar DATABASE_URL y reiniciar; nunca copiar sólo el archivo principal mientras haya WAL activo. El test de integración abre una copia real y verifica sus tablas y contenido.

La repetición sobre arquitectura confirmada conserva el análisis de origen y evita repetir la extracción. Al comparar estrategias, fijar el corpus y prompts: si cambian, no atribuir sus diferencias exclusivamente al debate. Las métricas de una repetición excluyen la extracción del análisis original, que debe contabilizarse aparte.
