import { createClient } from "@libsql/client";
import path from "node:path";
import { db } from "../src/server/repositories/sqlite";
import { indexCorpus } from "../src/server/knowledge/retriever";
const sourcePath = process.argv[2];
if (!sourcePath) throw Error("Pass a consistent SQLite source file");
const source = createClient({ url: `file:${path.resolve(sourcePath)}` }),
  target = await db();
if (
  Number(
    (await target.execute("SELECT COUNT(*) AS n FROM analyses")).rows[0].n,
  ) !== 0
)
  throw Error(
    "Target history must be empty; existing analyses will not be overwritten",
  );
const tables = ["analyses", "steps", "reviews"] as const;
const snapshots = await source.batch(
  tables.map((t) => `SELECT * FROM ${t}`),
  "read",
);
const statements = snapshots.flatMap((set, i) =>
  set.rows.map((row) => ({
    sql: `INSERT INTO ${tables[i]} (${set.columns.join(",")}) VALUES (${set.columns.map(() => "?").join(",")})`,
    args: set.columns.map((col) => row[col]),
  })),
);
if (statements.length) await target.batch(statements, "write");
await indexCorpus();
const counts: Record<string, number> = {};
for (let i = 0; i < tables.length; i++) {
  const n = Number(
    (await target.execute(`SELECT count(*) AS n FROM ${tables[i]}`)).rows[0].n,
  );
  if (n !== snapshots[i].rows.length) throw Error("History count mismatch");
  counts[tables[i]] = n;
}
console.log(JSON.stringify({ imported: counts, legacySessionsCopied: false }));
source.close();
target.close();
