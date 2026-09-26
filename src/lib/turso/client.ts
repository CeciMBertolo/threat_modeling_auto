import { createClient, type Client } from "@libsql/client";
let cached: Client | undefined;
export function getTursoClient(): Client {
  if (cached) return cached;
  const url = process.env.TURSO_DATABASE_URL; const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) throw new Error("Turso credentials are required when demo mode is disabled.");
  cached = createClient({ url, authToken }); return cached;
}
