# Casos reservados de evaluación

`cases/accounts.md`, `files.md` y `bookings.md` son arquitecturas sintéticas preparadas para evaluación, distintas del ejemplo de desarrollo `tests/fixtures/orders.md`. No se utilizaron para ajustar prompts. Antes de correr la batería, dos revisores deben anotar amenazas de referencia y resolver discrepancias; con un solo revisor se declara esa limitación.

Ejecutar A/B/C tres veces por caso sobre la misma arquitectura confirmada y modelo (27 ejecuciones), alternando orden. Conservar exportaciones JSON con modelo, corpus, tiempos, tokens y fallos. Etiquetar por activo, causa, condición previa e impacto, emparejar uno a uno y procesar con `pnpm evaluate`.

Esta carpeta prepara el experimento; no contiene una supuesta evaluación humana ni precisión inventada. Las 27 ejecuciones quedan como trabajo académico a realizar y no se confunden con pruebas automatizadas de ingeniería.
