import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import * as repo from "../src/server/repositories/sqlite";
import {
  assignExecution,
  claimAssigned,
  interruptAssigned,
} from "../src/server/repositories/execution-leases";
import { watchCancellation } from "../src/server/pipeline/worker-status";
import type { Analysis } from "../src/shared/schemas";
const dir = await mkdtemp(path.join(tmpdir(), "tm-workflow-"));
process.env.DATABASE_URL = `file:${dir}/workflow.sqlite`;
function job(): Analysis {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: "Lease test",
    status: "queued",
    phase: "extract",
    createdAt: now,
    updatedAt: now,
    documentHash: "fixture",
    chunks: [],
    architecture: null,
    config: { strategy: "single", rounds: 1 },
    architectureVersion: 0,
    fingerprint: "fixture",
    threats: [],
    synthesis: null,
    debates: [],
    knowledge: [],
    steps: [],
    reviews: [],
    error: null,
  };
}
await test("durable invocations claim only their assigned job and a duplicate cannot run it twice", async () => {
  const a = job(),
    b = job();
  await repo.create(a);
  await repo.create(b);
  const ta = await assignExecution(a.id),
    tb = await assignExecution(b.id);
  assert.equal((await claimAssigned(a.id, ta)).kind, "claimed");
  assert.equal((await claimAssigned(a.id, ta)).kind, "obsolete");
  assert.equal((await claimAssigned(b.id, tb)).kind, "busy");
  await repo.transition(a.id, "running", "cancelled");
  assert.equal((await claimAssigned(b.id, tb)).kind, "claimed");
  await repo.transition(b.id, "running", "cancelled");
});
await test("a replaced dispatch token prevents stale claiming, interruption and completion writes", async () => {
  const a = job();
  await repo.create(a);
  const old = await assignExecution(a.id),
    latest = await assignExecution(a.id);
  assert.equal((await claimAssigned(a.id, old)).kind, "obsolete");
  const claimed = await claimAssigned(a.id, latest);
  assert.equal(claimed.kind, "claimed");
  const previous = (await repo.get(a.id))!;
  await repo.transition(a.id, "running", "cancelled");
  await repo.transition(a.id, "cancelled", "queued");
  const replacement = await assignExecution(a.id);
  await claimAssigned(a.id, replacement);
  previous.status = "completed";
  await assert.rejects(repo.save(previous, "running"), /refused/);
  await interruptAssigned(a.id, latest);
  assert.equal((await repo.get(a.id))?.status, "running");
  await interruptAssigned(a.id, replacement);
  assert.equal((await repo.get(a.id))?.status, "interrupted");
});
await test("cancellation polling aborts a stale model invocation even when its replacement is running", async () => {
  const a = job();
  await repo.create(a);
  const token = await assignExecution(a.id);
  await claimAssigned(a.id, token);
  const controller = new AbortController();
  const stop = watchCancellation(a.id, controller, 5, token);
  try {
    const aborted = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("No cancellation observed")),
        1000,
      );
      controller.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
    await repo.transition(a.id, "running", "cancelled");
    await repo.transition(a.id, "cancelled", "queued");
    const newToken = await assignExecution(a.id);
    await claimAssigned(a.id, newToken);
    await aborted;
    await repo.transition(a.id, "running", "cancelled");
  } finally {
    stop();
  }
});
(await repo.db()).close();
