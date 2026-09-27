import { createClient } from "@libsql/client";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  throw new Error("TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required.");
}

const client = createClient({ url, authToken });
const migrationsDirectory = path.join(process.cwd(), "src", "lib", "turso", "migrations");

try {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const migrationNames = (await readdir(migrationsDirectory))
    .filter((name) => name.endsWith(".sql"))
    .sort();

  for (const name of migrationNames) {
    const applied = await client.execute({
      sql: "SELECT 1 FROM schema_migrations WHERE name = ?",
      args: [name],
    });
    if (applied.rows.length > 0) {
      console.log(`already applied: ${name}`);
      continue;
    }

    const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
    const statements = sql
      .split(";")
      .map((statement) => statement.trim())
      .filter(Boolean)
      .map((statement) => ({ sql: statement }));

    await client.batch([
      ...statements,
      { sql: "INSERT INTO schema_migrations(name) VALUES (?)", args: [name] },
    ], "write");
    console.log(`applied: ${name}`);
  }

  const tables = await client.execute(`
    SELECT name FROM sqlite_master
    WHERE type = 'table'
      AND name IN ('schema_migrations', 'threat_models', 'analysis_runs', 'findings')
    ORDER BY name
  `);
  console.log(`verified tables: ${tables.rows.map((row) => row.name).join(", ")}`);
} finally {
  client.close();
}
