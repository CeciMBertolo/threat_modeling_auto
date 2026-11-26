# Métricas: distinguir observaciones de proyecciones

La página `/metrics` reúne el registro completo de Turso. Tokens y duraciones provienen de llamadas reales; el ahorro humano es un escenario configurable. Las muestras de desarrollo, la revisión automática y los supuestos no se presentan como una evaluación académica independiente.

El tiempo automático no incluye pausas preventivas por cuota ni esperas del operador. Una ejecución puede tardar varios minutos de reloj aunque sus llamadas al modelo sumen segundos; el panel paso a paso muestra la próxima etapa y cuándo podrá continuar.

| Medida                 | Definición                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tokens                 | Entrada y salida informadas por cada intento, incluidos reintentos fallidos con telemetría. Un valor ausente no se inventa ni se completa con cero: el total se identifica como mínimo conocido. |
| Tiempo automático      | Suma de duraciones registradas de los intentos, incluidos errores. No representa horas de trabajo humano ni el tiempo de espera entre extracción y confirmación.                                 |
| Mediana                | Mediana del tiempo automático acumulado de las ejecuciones completas con etapas registradas. Se informa el tamaño de muestra.                                                                    |
| Documentos completados | Hashes de entrada distintos con al menos una ejecución completa. Repetir estrategias A/B/C no multiplica el impacto proyectado.                                                                  |
| Revisión completa      | Todas las candidatas de la ejecución tienen una decisión final registrada. No acredita una evaluación externa ni detecta amenazas omitidas.                                                      |

## Falsos positivos

El botón FP selecciona rechazo por falso positivo y enfoca el motivo; guardar registra autor, fecha, método, clasificación y explicación. El historial anterior permanece disponible. Se cuenta solamente la revisión más reciente de cada hallazgo.

Se considera sustentado un hallazgo confirmado y FP uno rechazado explícitamente como falso positivo. Los descartes sin clasificación, pendientes e inciertos se muestran aparte. La proporción FP es `FP / (sustentados + FP)`; la precisión sobre clasificados es `sustentados / (sustentados + FP)`. Sin muestra se muestra «Sin muestra», nunca 100 %.

La proporción FP **no** es la tasa estadística `FP/(FP+TN)`. No hay verdaderos negativos identificados ni un inventario independiente completo de amenazas esperadas, por lo que no se calculan exactitud global o recall.

`evaluationMethod=human` y `codex_development` se presentan por separado. Las etiquetas de Codex son revisión automática de desarrollo sobre la documentación y las salidas registradas; no sustituyen etiquetado humano ciego ni demuestran una mejora causada por el debate. Las tres corridas de negocios diferentes no constituyen una comparación A/B/C controlada.

## Impacto de negocio

El responsable acordó estos supuestos iniciales:

- Jornada: 8 h.
- Un TM manual: 2–5 días, es decir 16–40 h humanas.
- Con la herramienta: 2 h humanas de preparación, corrección y revisión por TM.
- Volumen: 2–3 TM por sprint.

El ahorro estimado por TM es `horas manuales − horas humanas con la herramienta`: **14–38 h**. Para el volumen indicado da **28–114 h por sprint**, con reducción estimada de esfuerzo de **87,5–95 %**. Los intervalos comparan escenarios; no son intervalos de confianza ni resultados de un ensayo.

La proyección acumulada multiplica el intervalo por documentos distintos completados. Sigue siendo potencial: no se ha cronometrado preparación y revisión reales ni demostrado equivalencia de calidad con un TM manual. El cómputo automático se informa por separado y no se resta como si fuera trabajo humano. Un escenario donde la herramienta exija más trabajo humano puede producir ahorro negativo; no se oculta.

Los supuestos se pueden editar en la interfaz y se guardan en Turso con autor y fecha. Antes de defender ahorro observado, se necesita una muestra independiente con TM manual comparable, complejidad similar, criterios de calidad comunes y tiempos humanos medidos.
