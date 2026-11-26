# Validación de laboratorio · 26/11/2026

La aplicación completó un flujo real con Ollama y SQLite persistente. La ingeniería funciona; **la calidad del modelo local no está validada para defender precisión ni una mejora del debate**. Los resultados observados muestran por qué la revisión del operador es obligatoria.

## Ejecución real

Caso sintético de desarrollo: `tests/fixtures/orders.md`. Análisis `5870d907-06d1-4474-8b10-84b87330c165`, con arquitectura confirmada y heredada del ensayo de extracción anterior. Modelo `qwen3:1.7b`, temperatura cero, dos threads, contexto 16.384, sin herramientas. Una ronda Red/Blue, seis candidatas, sin reintentos en esa ejecución.

| Etapa                             |                  Duración |
| --------------------------------- | ------------------------: |
| STRIDE                            |                 414,697 s |
| Red                               |                 231,091 s |
| Blue                              |                 271,348 s |
| Síntesis                          |                 373,075 s |
| Total automático de la repetición | 1.290,211 s (21 min 30 s) |

El proveedor informó 11.964 tokens de entrada y 4.062 de salida: 16.026 en total. La extracción original tardó otros 143,563 segundos y no se vuelve a cargar en la repetición. Las esperas del operador no forman parte de esos tiempos. La meta exploratoria de cinco minutos del RFC **no se alcanzó en esta CPU**.

El reporte sin revisión del operador queda en `evidence/local-qwen3-17b.json`. La huella del modelo y el entorno están en `evidence/lab-runtime.json`.

## Calidad observada

- El piloto inicial generó cinco categorías Spoofing. Tras explicitar la taxonomía y el esquema, produjo categorías diferentes, pero siguió proponiendo escenarios débiles o no documentados. El cambio de categorías no demuestra una mejora de precisión.
- Red y Blue devolvieron exactamente el mismo objeto en la ejecución completa. No hubo contraste independiente observable. La síntesis conservó los candidatos; no se interpreta como validación de sus afirmaciones.
- El candidato T3 afirmaba que se podían rechazar pedidos. Sus referencias D2 y D6 no documentan esa operación. Se rechazó desde la interfaz con un motivo persistido.
- T6 se refiere a un problema documentado en D5: el rol de una exportación administrativa viene del JSON del cliente. Se probó la edición del título, de la mitigación y la confirmación con un motivo. Estas acciones son pruebas funcionales de desarrollo, **no etiquetas de una evaluación académica ciega**.

## Comparación adicional de modelo

Se descargó `qwen2.5:3b` desde el catálogo oficial de Ollama y se ejecutó una comprobación del rol Blue sobre la misma arquitectura, candidatas, documentos, fuentes y salida Red del caso anterior. Se esperó a que no hubiera un trabajo del caso en curso y se descargó el modelo anterior de memoria antes de ejecutar el otro.

El modelo de 3B consumió 359,998 s, informó 3.365 tokens de entrada y 717 de salida, y devolvió un objeto **idéntico** al Blue de 1,7B. Ese ensayo no mostró un beneficio que justificara cambiar el modelo predeterminado. Es una comprobación de desarrollo de un único rol/caso, no un ranking de modelos ni la evaluación reservada. Evidencia: `evidence/model-check-qwen25-3b.json`.

## Comprobaciones de producto

La suite comprueba contratos, referencias, puntuación, dos rondas, estrategias A/B, checkpoints, cancelación, límites acumulados, restauración de SQLite y reconexión tras una caída HTTP. El flujo de una ronda se ejecutó realmente; la topología de dos rondas se verificó con un proveedor inyectado de prueba, sin presentarlo como una segunda corrida real.

En QA de navegador se detectó que un fetch fallido detenía el polling mientras el backend seguía trabajando. Se corrigió la recuperación automática y se añadió un servidor de prueba que corta la primera conexión y entrega luego el estado terminal. Se muestran por separado la decisión de síntesis y la revisión del operador.

## Qué falta para evaluar la hipótesis académica

Configurar un modelo con mayor capacidad (el adaptador Groq original está preparado) y ejecutar las 27 corridas reservadas con revisión ciega descritas en `DEFENSE.md`. No hay una clave cloud configurada y la PoC no envió documentación de arquitectura a un proveedor externo. También debe comprobarse el comportamiento de ese proveedor con su clave antes de usarlo en la defensa.

El diseño, los contratos, las trazas y la revisión pueden demostrarse con el reporte guardado. No se debe usar este ensayo local para afirmar detección confiable de vulnerabilidades, cumplimiento NIST/OWASP o superioridad del debate.

## Persistencia y cierre operativo

Se creó una copia consistente de SQLite en el LXC con `VACUUM INTO` y `integrity_check=ok`. Se restauró además en la Mac: cuatro análisis y dos revisiones conservados, sin trabajos activos copiados. El historial y las decisiones se consultan sin depender del modelo; para generar análisis nuevos se necesita configurar un proveedor. La base local vive en `data/academic.sqlite`, ignorada por Git.

El servicio se reinició para desplegar la interfaz corregida; las comprobaciones HTTP posteriores verifican resultados, revisiones, exportaciones, origen y sesión. El caché de Qwen2.5 de 3B se retiró después de guardar la evidencia, porque no aportó mejora en el ensayo.

Se inspeccionó el informe en escritorio y con viewport de 390 × 844 y 320 × 740: en ambos anchos móviles no hubo desborde horizontal del documento. Después se verificó también la selección real: T6 en escritorio y T3 en móvil, con el detalle a unos 16 px del borde superior y el estado de revisión correcto.

El usuario cerró el aviso de contraseñas de Chrome. Otra extensión bloqueó inicialmente el control; al recuperar el acceso se completaron las comprobaciones de selección, debate, fuentes, métricas y firma de Cecilia. No hubo desborde horizontal a 390 ni 320 px. La extensión volvió a interrumpir la última captura, después de esas comprobaciones; se conservan las capturas anteriores de escritorio y móvil en `artifacts/`. Los resultados observados se registran en `evidence/ui-checks.json`.

## Autoría de la interfaz

La firma solicitada es «Construido por Cecilia Bertolo». Se reemplazaron la marca y el enlace anterior en login, barra lateral y pie. Tipado, formato y build de producción pasaron. Una comprobación HTTP contra el servicio desplegado verificó la firma tanto en login como en el espacio autenticado y la ausencia de la marca y del eslogan anterior (`evidence/branding.json`). El rollback de esta corrección se limita a los dos componentes y los estilos asociados; no modifica datos ni el pipeline.

## Modelo local de mayor capacidad · Qwen3 4B

Por preferencia del usuario se mantuvo toda la inferencia local y se probó `qwen3:4b-instruct-2507-q4_K_M` del catálogo oficial. La llamada usó el mismo rol Blue, prompt `academic-prompts-3`, arquitectura, seis candidatas, fuentes y observaciones Red del ensayo anterior. No es una ejecución completa con ese modelo ni una evaluación reservada.

Consumió **843,277 segundos (14 min 3 s)**, 3.365 tokens de entrada y 1.005 de salida informados. Con contexto de 16.384 y dos threads, Ollama informó unos 4.877 MiB para el modelo cargado; el servicio web permaneció activo. La salida fue diferente del baseline, pero **los seis dictámenes siguieron siendo `supported`**. El escenario T3 de rechazar pedidos volvió a considerarse respaldado, pese a no existir ese endpoint en el documento. También confundió la falta de límites en la API con una base de datos expuesta directamente.

La prueba no mostró una corrección de esos errores que justificara cambiar el predeterminado a un modelo más lento. Se conserva Qwen3 1.7B como perfil del laboratorio; el 4B queda descargado para otros ensayos y se descargó de memoria al finalizar. No se configuraron claves ni inferencia cloud. El resultado íntegro, digest, parámetros y decisión quedan en `evidence/model-check-qwen3-4b.json`. La revisión humana sigue siendo necesaria y no se considera demostrada la hipótesis de mejora mediante debate.
