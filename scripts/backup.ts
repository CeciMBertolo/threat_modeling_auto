import { db } from "../src/server/repositories/sqlite";
import { chmod } from "node:fs/promises";
import path from "node:path";
const target = path.resolve(
  process.argv[2] || `data/backup-${Date.now()}.sqlite`,
);
const c = await db();
await c.execute({ sql: "VACUUM INTO ?", args: [target] });
await chmod(target, 0o600);
const { createClient } = await import("@libsql/client");
const copy = createClient({ url: `file:${target}` });
const result = await copy.execute("PRAGMA integrity_check");
if (result.rows[0]?.integrity_check !== "ok")
  throw new Error("Backup integrity check failed");
console.log(`Consistent SQLite backup verified: ${target}`);
copy.close();
c.close();
