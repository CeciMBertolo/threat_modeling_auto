import { createClient, type Client } from "@libsql/client";
import { mkdir, chmod } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Analysis, Step, Review } from "../../shared/schemas";
const globalDb = globalThis as typeof globalThis & {
  academicDb?: Promise<Client>;
};
export function db(): Promise<Client> {
  return (globalDb.academicDb ??= (async () => {
    const url =
      process.env.DATABASE_URL ||
      `file:${path.resolve("data/academic.sqlite")}`;
    if (!url.startsWith("file:"))
      throw new Error("This PoC requires a local SQLite file.");
    const filename = url.startsWith("file:/")
      ? fileURLToPath(url)
      : path.resolve(url.slice(5));
    await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
    process.umask(0o077);
    const client = createClient({ url: `file:${filename}` });
    await client.execute("PRAGMA journal_mode=WAL");
    await client.execute("PRAGMA foreign_keys=ON");
    await client.execute("PRAGMA busy_timeout=5000");
    await client.executeMultiple(`
      CREATE TABLE IF NOT EXISTS analyses(id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, phase TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS one_active_job ON analyses((1)) WHERE status='running';
      CREATE TABLE IF NOT EXISTS steps(analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE, name TEXT NOT NULL, attempt INTEGER NOT NULL, status TEXT NOT NULL, output TEXT, started_at TEXT NOT NULL, duration_ms INTEGER NOT NULL, usage TEXT, error TEXT, fingerprint TEXT NOT NULL, PRIMARY KEY(analysis_id,name,attempt));
      CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT, analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE, threat_id TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS login_limits(key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS knowledge(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(id UNINDEXED, content, tokenize='unicode61 remove_diacritics 2');
      PRAGMA user_version=1;
    `);
    await chmod(filename, 0o600);
    return client;
  })());
}
function payload(a: Analysis) {
  const { steps: _s, reviews: _r, ...rest } = a;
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
      sql: "INSERT INTO analyses VALUES (?,?,?,?,?,?,?)",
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
      sql: "SELECT payload,status,phase FROM analyses WHERE id=?",
      args: [id],
    })
  ).rows[0];
  if (!row) return null;
  const a = JSON.parse(String(row.payload)) as Analysis;
  a.status = String(row.status) as Analysis["status"];
  a.phase = String(row.phase) as Analysis["phase"];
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
    sql: `UPDATE analyses SET title=?,status=?,phase=?,payload=?,updated_at=? WHERE id=?${expectedStatus ? " AND status=?" : ""}`,
    args: [
      a.title,
      a.status,
      a.phase,
      payload(a),
      a.updatedAt,
      a.id,
      ...(expectedStatus ? [expectedStatus] : []),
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
  const tx = await c.transaction("write");
  try {
    const active = (
      await tx.execute("SELECT id FROM analyses WHERE status='running'")
    ).rows[0];
    if (active) {
      await tx.rollback();
      return null;
    }
    const queued = (
      await tx.execute(
        "SELECT id FROM analyses WHERE status='queued' ORDER BY created_at LIMIT 1",
      )
    ).rows[0];
    if (!queued) {
      await tx.rollback();
      return null;
    }
    await tx.execute({
      sql: "UPDATE analyses SET status='running' WHERE id=? AND status='queued'",
      args: [String(queued.id)],
    });
    await tx.commit();
    return get(String(queued.id));
  } catch (e) {
    await tx.rollback();
    throw e;
  }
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
