import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { workerEnabled } from "../src/server/deployment";
import { db } from "../src/server/repositories/sqlite";
import { requireExecution } from "../src/server/pipeline/execution";
const temp = await mkdtemp(path.join(tmpdir(), "tm-serverless-"));
const filename = path.join(temp, "test.sqlite");
process.env.DATABASE_URL = `file:${filename}`;
await test("Vercel never starts a model worker or falls back to local SQLite", async () => {
  process.env.VERCEL = "1";
  process.env.NEXT_RUNTIME = "nodejs";
  assert.equal(workerEnabled(), false);
  const { register } = await import("../src/instrumentation");
  await register();
  await assert.rejects(db(), /Configure Turso/);
  await assert.rejects(access(filename));
});
await test("a failed database initialization can be retried after fixing configuration", async () => {
  delete process.env.VERCEL;
  process.env.WORKER_ENABLED = "true";
  assert.equal(workerEnabled(), true);
  const c = await db();
  assert.ok(
    (await c.execute("SELECT name FROM sqlite_master WHERE name='users'")).rows
      .length,
  );
  c.close();
});
await test("paused analysis refuses model work without opening a DB or starting a worker", async () => {
  process.env.ANALYSIS_ENABLED = "false";
  assert.equal(workerEnabled(), false);
  await assert.rejects(
    requireExecution(),
    (error: unknown) =>
      error instanceof Error && "status" in error && error.status === 503,
  );
});
await test("a configured durable executor enables analysis without starting a persistent worker", async () => {
  process.env.VERCEL = "1";
  process.env.ANALYSIS_ENABLED = "true";
  process.env.EXECUTION_MODE = "workflow";
  process.env.LLM_PROVIDER = "groq";
  process.env.LLM_MODEL = "fixture";
  process.env.GROQ_API_KEY = "fixture-only";
  assert.equal(workerEnabled(), false);
  await requireExecution();
  delete process.env.GROQ_API_KEY;
  await assert.rejects(requireExecution(), /API key/);
});
