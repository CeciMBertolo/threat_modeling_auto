import { createClient, type Client } from "@libsql/client";
import { mkdir, chmod } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Analysis, Step, Review } from "../../shared/schemas";
export const schemaStatements = `
      CREATE TABLE IF NOT EXISTS analyses(id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, phase TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS one_active_job ON analyses((1)) WHERE status='running';
      CREATE TABLE IF NOT EXISTS steps(analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE, name TEXT NOT NULL, attempt INTEGER NOT NULL, status TEXT NOT NULL, output TEXT, started_at TEXT NOT NULL, duration_ms INTEGER NOT NULL, usage TEXT, error TEXT, fingerprint TEXT NOT NULL, PRIMARY KEY(analysis_id,name,attempt));
      CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE, threat_id TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL,user_id TEXT REFERENCES users(id));
      CREATE TABLE IF NOT EXISTS login_limits(key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS worker_state(id TEXT PRIMARY KEY,last_seen_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS execution_leases(analysis_id TEXT PRIMARY KEY REFERENCES analyses(id) ON DELETE CASCADE,token TEXT NOT NULL,updated_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS metrics_settings(id TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_by TEXT REFERENCES users(id),updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS provider_quota(provider TEXT PRIMARY KEY,next_at INTEGER NOT NULL,lease TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS provider_reservations(id TEXT PRIMARY KEY,provider TEXT NOT NULL,created_at INTEGER NOT NULL,tokens INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS quota_window ON provider_reservations(provider,created_at);
      CREATE TABLE IF NOT EXISTS knowledge(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(id UNINDEXED, content, tokenize='unicode61 remove_diacritics 2');
    `
  .split(";")
  .map((sql) => sql.trim())
  .filter(Boolean);
const globalDb = globalThis as typeof globalThis & {
  academicDb?: Promise<Client>;
};
export function db(): Promise<Client> {
  return (globalDb.academicDb ??= (async () => {
    const url =
      process.env.DATABASE_URL ||
      `file:${path.resolve("data/academic.sqlite")}`;
    const local = url.startsWith("file:");
    if (process.env.VERCEL === "1" && local)
      throw new Error(
        "Configure Turso for the Vercel API; local SQLite is not persistent there.",
      );
    if (!local && !url.startsWith("libsql://") && !url.startsWith("https://"))
      throw new Error("Use a local SQLite file or a TLS Turso URL.");
    if (!local && !process.env.DATABASE_AUTH_TOKEN)
      throw new Error("Configure DATABASE_AUTH_TOKEN on the backend.");
    const filename = local
      ? url.startsWith("file:/")
        ? fileURLToPath(url)
        : path.resolve(url.slice(5))
      : null;
    if (filename) {
      await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
      process.umask(0o077);
    }
    const client = createClient({
      url: filename ? `file:${filename}` : url,
      ...(!local ? { authToken: process.env.DATABASE_AUTH_TOKEN } : {}),
    });
    if (local) {
      await client.execute("PRAGMA journal_mode=WAL");
      await client.execute("PRAGMA busy_timeout=5000");
    }
    await client.execute("PRAGMA foreign_keys=ON");
    await client.batch(schemaStatements, "write");
    if (local) await client.execute("PRAGMA user_version=2");
    const columns = (await client.execute("PRAGMA table_info(sessions)")).rows;
    if (!columns.some((c) => c.name === "user_id"))
      await client.execute(
        "ALTER TABLE sessions ADD COLUMN user_id TEXT REFERENCES users(id)",
      );
    if (filename) await chmod(filename, 0o600);
    return client;
  })().catch((error) => {
    delete globalDb.academicDb;
    throw error;
  }));
}
function payload(a: Analysis) {
  const { steps: _s, reviews: _r, executionToken: _token, ...rest } = a;
  return JSON.stringify(rest);
}
export async function create(a: Analysis) {
  const c = await db();
  const tx = await c.transaction("write");
  try {
    const count = await tx.execute(
      "SELECT COUNT(*) AS n FROM analyses WHERE status IN ('queued','running')",
    );
    if (Number(count.rows[0].n) >= 3)
      throw new Error("Queue full: finish or cancel a pending analysis.");
    await tx.execute({
      sql: "INSERT INTO analyses(id,title,status,phase,payload,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
      args: [
        a.id,
        a.title,
        a.status,
        a.phase,
        payload(a),
        a.createdAt,
        a.updatedAt,
      ],
    });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}
export async function get(id: string): Promise<Analysis | null> {
  const c = await db();
  const row = (
    await c.execute({
      sql: "SELECT a.payload,a.status,a.phase,l.token FROM analyses a LEFT JOIN execution_leases l ON l.analysis_id=a.id WHERE a.id=?",
      args: [id],
    })
  ).rows[0];
  if (!row) return null;
  const a = JSON.parse(String(row.payload)) as Analysis;
  a.status = String(row.status) as Analysis["status"];
  a.phase = String(row.phase) as Analysis["phase"];
  if (row.token) a.executionToken = String(row.token);
  const [steps, reviews] = await Promise.all([
    c.execute({
      sql: "SELECT * FROM steps WHERE analysis_id=? ORDER BY started_at,rowid",
      args: [id],
    }),
    c.execute({
      sql: "SELECT payload FROM reviews WHERE analysis_id=? ORDER BY id",
      args: [id],
    }),
  ]);
  a.steps = steps.rows.map((r) => ({
    name: String(r.name),
    status: String(r.status),
    attempt: Number(r.attempt),
    startedAt: String(r.started_at),
    durationMs: Number(r.duration_ms),
    usage: r.usage ? JSON.parse(String(r.usage)) : null,
    error: r.error ? String(r.error) : null,
    output: r.output ? JSON.parse(String(r.output)) : undefined,
  }));
  a.reviews = reviews.rows.map((r) => JSON.parse(String(r.payload)) as Review);
  return a;
}
export async function list() {
  const c = await db();
  return (
    await c.execute(
      "SELECT id,title,status,phase,created_at,updated_at FROM analyses ORDER BY created_at DESC LIMIT 50",
    )
  ).rows;
}
export async function save(a: Analysis, expectedStatus?: Analysis["status"]) {
  const c = await db();
  a.updatedAt = new Date().toISOString();
  const result = await c.execute({
    sql: `UPDATE analyses SET title=?,status=?,phase=?,payload=?,updated_at=? WHERE id=?${expectedStatus ? " AND status=?" : ""}${a.executionToken ? " AND EXISTS (SELECT 1 FROM execution_leases WHERE analysis_id=analyses.id AND token=?)" : ""}`,
    args: [
      a.title,
      a.status,
      a.phase,
      payload(a),
      a.updatedAt,
      a.id,
      ...(expectedStatus ? [expectedStatus] : []),
      ...(a.executionToken ? [a.executionToken] : []),
    ],
  });
  if (!result.rowsAffected)
    throw new Error("Analysis changed or cancelled; write refused.");
}
export async function transition(
  id: string,
  from: Analysis["status"],
  to: Analysis["status"],
  phase?: Analysis["phase"],
) {
  const c = await db();
  const result = await c.execute({
    sql: `UPDATE analyses SET status=?,updated_at=?${phase ? ",phase=?" : ""} WHERE id=? AND status=?`,
    args: [to, new Date().toISOString(), ...(phase ? [phase] : []), id, from],
  });
  return result.rowsAffected === 1;
}
export async function claim(): Promise<Analysis | null> {
  const c = await db();
  const result = await c.execute({
    sql: `UPDATE analyses SET status='running',updated_at=? WHERE id=(SELECT id FROM analyses WHERE status='queued' ORDER BY created_at,rowid LIMIT 1) AND NOT EXISTS (SELECT 1 FROM analyses WHERE status='running') RETURNING id`,
    args: [new Date().toISOString()],
  });
  return result.rows[0] ? get(String(result.rows[0].id)) : null;
}
export async function recordStep(id: string, step: Step, fingerprint: string) {
  const c = await db();
  await c.execute({
    sql: "INSERT OR REPLACE INTO steps VALUES (?,?,?,?,?,?,?,?,?,?)",
    args: [
      id,
      step.name,
      step.attempt,
      step.status,
      step.output === undefined ? null : JSON.stringify(step.output),
      step.startedAt,
      step.durationMs,
      step.usage ? JSON.stringify(step.usage) : null,
      step.error,
      fingerprint,
    ],
  });
}
export async function checkpoint(
  id: string,
  name: string,
  fingerprint: string,
) {
  const c = await db();
  const row = (
    await c.execute({
      sql: "SELECT output FROM steps WHERE analysis_id=? AND name=? AND status='completed' AND fingerprint=? ORDER BY attempt DESC LIMIT 1",
      args: [id, name, fingerprint],
    })
  ).rows[0];
  return row?.output ? (JSON.parse(String(row.output)) as unknown) : undefined;
}
export async function addReview(id: string, review: Review) {
  const c = await db();
  await c.execute({
    sql: "INSERT INTO reviews(analysis_id,threat_id,payload) VALUES (?,?,?)",
    args: [id, review.threatId, JSON.stringify(review)],
  });
}
export async function recoverInterrupted() {
  const c = await db();
  await c.execute(
    "UPDATE analyses SET status='interrupted' WHERE status='running'",
  );
  await c.execute(
    "UPDATE steps SET duration_ms=MAX(duration_ms,CAST((julianday('now')-julianday(started_at))*86400000 AS INTEGER),0),status='interrupted',error='Process restarted before response' WHERE status='running'",
  );
}

export async function analysisStatus(id: string) {
  const r = await (
    await db()
  ).execute({ sql: "SELECT status FROM analyses WHERE id=?", args: [id] });
  return r.rows[0]?.status ? String(r.rows[0].status) : null;
}
export async function heartbeat() {
  await (
    await db()
  ).execute({
    sql: "INSERT INTO worker_state VALUES ('local',?) ON CONFLICT(id) DO UPDATE SET last_seen_at=excluded.last_seen_at",
    args: [Date.now()],
  });
}
export async function workerStatus() {
  const row = (
    await (
      await db()
    ).execute("SELECT last_seen_at FROM worker_state WHERE id='local'")
  ).rows[0];
  const lastSeen = row ? Number(row.last_seen_at) : null;
  return {
    available: lastSeen !== null && Date.now() - lastSeen < 30000,
    lastSeen,
  };
}
