import test from "node:test";
import assert from "node:assert/strict";
import { executionPlan } from "../src/shared/execution-plan";
import type { Analysis } from "../src/shared/schemas";
const a = (): Analysis => ({
  id: "fixture",
  title: "test",
  status: "queued",
  phase: "extract",
  createdAt: "2026-11-26",
  updatedAt: "2026-11-26",
  documentHash: "fixture",
  chunks: [],
  architecture: null,
  config: { strategy: "debate", rounds: 2 },
  architectureVersion: 0,
  fingerprint: "fixture",
  threats: [],
  synthesis: null,
  debates: [],
  knowledge: [],
  steps: [],
  reviews: [],
  error: null,
});
test("the whole two-round plan is visible before the first agent starts", () => {
  const plan = executionPlan(a());
  assert.equal(plan.length, 9);
  assert.ok(plan.every((s) => s.state === "pending"));
  assert.ok(plan.some((s) => s.name === "Blue Team · 2"));
});
test("quota waiting is distinct from failure and the latest successful retry resolves its stage", () => {
  const analysis = a();
  analysis.waitingForStage = "Blue Team · 1";
  analysis.waitingForQuotaUntil = Date.now() + 75000;
  analysis.architectureVersion = 1;
  analysis.steps = [
    {
      name: "Red Team · 1",
      attempt: 1,
      status: "failed",
      startedAt: "2026-11-26",
      durationMs: 10,
      error: "old",
      usage: null,
    },
    {
      name: "Red Team · 1",
      attempt: 2,
      status: "completed",
      startedAt: "2026-11-26",
      durationMs: 2000,
      error: null,
      usage: null,
    },
  ];
  const plan = executionPlan(analysis);
  assert.equal(plan.find((s) => s.name === "Red Team · 1")?.state, "completed");
  assert.equal(plan.find((s) => s.name === "Blue Team · 1")?.state, "waiting");
  assert.equal(
    plan.find((s) => s.name === "Confirmación de arquitectura")?.state,
    "completed",
  );
  assert.equal(plan.find((s) => s.name === "Synthesis")?.state, "pending");
});
test("no-candidate paths mark conditional debate and synthesis as skipped, not executed", () => {
  const analysis = a();
  analysis.status = "completed";
  analysis.architectureVersion = 1;
  const plan = executionPlan(analysis);
  assert.equal(plan.find((s) => s.name === "Red Team · 1")?.state, "skipped");
  assert.equal(
    plan.find((s) => s.name === "Resultado final")?.state,
    "completed",
  );
});
