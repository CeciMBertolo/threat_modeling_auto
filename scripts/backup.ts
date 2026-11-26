import { db, schemaStatements } from "../src/server/repositories/sqlite";
import { chmod, mkdir } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@libsql/client";
const target = path.resolve(
  process.argv[2] || `data/backup-${Date.now()}.sqlite`,
);
await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
const c = await db();
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"))
  await c.execute({ sql: "VACUUM INTO ?", args: [target] });
else {
  const tables = [
    "users",
    "analyses",
    "steps",
    "reviews",
    "sessions",
    "login_limits",
    "knowledge",
    "knowledge_fts",
    "worker_state",
    "execution_leases",
    "metrics_settings",
    "provider_quota",
    "provider_reservations",
  ];
  const snapshot = await c.batch(
    tables.map((t) => `SELECT * FROM ${t}`),
    "read",
  );
  const output = createClient({ url: `file:${target}` });
  await output.execute("PRAGMA foreign_keys=ON");
  await output.batch(schemaStatements, "write");
  for (let i = 0; i < tables.length; i++) {
    const set = snapshot[i];
    if (set.rows.length)
      await output.batch(
        set.rows.map((row) => ({
          sql: `INSERT INTO ${tables[i]} (${set.columns.map((s) => '"' + s.replaceAll('"', '""') + '"').join(",")}) VALUES (${set.columns.map(() => "?").join(",")})`,
          args: set.columns.map((col) => row[col]),
        })),
        "write",
      );
  }
  output.close();
}
await chmod(target, 0o600);
const copy = createClient({ url: `file:${target}` });
const result = await copy.execute("PRAGMA integrity_check");
if (result.rows[0]?.integrity_check !== "ok")
  throw Error("Backup integrity check failed");
console.log(JSON.stringify({ backup: target, integrity: "ok" }));
copy.close();
c.close();
