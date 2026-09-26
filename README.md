# Threat Modeling Auto

POC full-stack para convertir una descripción de arquitectura en un threat model priorizado. Incluye modo demo determinista, pipeline real Red Team / Blue Team mediante LangChain, repositorio Turso, conocimiento OWASP local y reporte imprimible.

## Desarrollo

1. Use Node 24.21.0 y pnpm 12.6.0.
2. Copie `.env.example` a `.env.local`.
3. Ejecute `pnpm install` y `pnpm dev`.

El modo demo funciona sin credenciales. Para el pipeline real configure OpenAI y Turso, y cambie `THREAT_MODEL_DEMO_MODE=false`.
