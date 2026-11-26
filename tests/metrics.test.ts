import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateMetrics,
  estimateImpact,
  DEFAULT_BASELINE,
  BaselineSchema,
  type MetricAnalysis,
  type MetricStep,
} from "../src/shared/metrics";
import { ReviewSchema } from "../src/shared/schemas";
import { runTokenBudget, outputBudget } from "../src/server/llm/client";
test("cloud profile budgets cover structured prompts, debate and conservative retry reservations", () => {
  const before = process.env.LLM_PROVIDER;
  try {
    process.env.LLM_PROVIDER = "groq";
    assert.equal(outputBudget(), 4000);
    assert.equal(runTokenBudget(false), 60000);
    assert.equal(runTokenBudget(true), 90000);
    process.env.LLM_PROVIDER = "ollama";
    assert.equal(runTokenBudget(false), 30000);
    assert.equal(runTokenBudget(true), 50000);
  } finally {
    if (before === undefined) delete process.env.LLM_PROVIDER;
    else process.env.LLM_PROVIDER = before;
  }
});
const a = (id: string, hash = id, status = "completed"): MetricAnalysis => ({
  id,
  title: id,
  documentHash: hash,
  status,
  strategy: "debate",
  createdAt: "2026-11-26T12:00:00Z",
  threatIds: ["T1", "T2", "T3"],
});
test("business baseline yields 14–38 hours per TM and 28–114 hours per sprint", () => {
  const r = estimateImpact(DEFAULT_BASELINE, 3);
  assert.deepEqual(r.perTm, { min: 14, max: 38 });
  assert.deepEqual(r.sprint, { min: 28, max: 114 });
  assert.deepEqual(r.projectedHours, { min: 42, max: 114 });
  assert.deepEqual(r.percentage, { min: 87.5, max: 95 });
});
test("impact does not hide a scenario where tool-assisted human effort is higher", () => {
  const r = estimateImpact({ ...DEFAULT_BASELINE, humanHoursPerTm: 50 }, 1);
  assert.deepEqual(r.perTm, { min: -34, max: -10 });
  assert.deepEqual(r.sprint, { min: -102, max: -20 });
  assert.equal(
    BaselineSchema.safeParse({ ...DEFAULT_BASELINE, manualDaysMax: 1 }).success,
    false,
  );
  assert.equal(
    BaselineSchema.safeParse({ ...DEFAULT_BASELINE, tmsPerSprintMax: 1 })
      .success,
    false,
  );
});
test("all attempts consume time, partial token counts stay partial and repeats do not multiply impact", () => {
  const steps: MetricStep[] = [
    {
      analysisId: "A",
      name: "Parser",
      status: "completed",
      durationMs: 100,
      inputTokens: 10,
      outputTokens: 5,
      provider: "groq",
      model: "test",
    },
    {
      analysisId: "A",
      name: "STRIDE",
      status: "failed",
      durationMs: 200,
      inputTokens: null,
      outputTokens: 3,
      provider: "groq",
      model: "test",
    },
    {
      analysisId: "B",
      name: "STRIDE",
      status: "completed",
      durationMs: 500,
      inputTokens: 20,
      outputTokens: 10,
      provider: "groq",
      model: "test",
    },
    {
      analysisId: "C",
      name: "Parser",
      status: "interrupted",
      durationMs: 50,
      inputTokens: null,
      outputTokens: null,
      provider: "unknown",
      model: "unknown",
    },
  ];
  const r = aggregateMetrics(
    [
      a("A", "same"),
      a("B", "same"),
      a("C", "different", "failed"),
      a("D", "new", "awaiting_confirmation"),
    ],
    steps,
    [],
    DEFAULT_BASELINE,
  );
  assert.equal(r.totals.totalTokens, 48);
  assert.equal(r.totals.unknownUsage, 2);
  assert.equal(r.totals.durationMs, 850);
  assert.equal(r.totals.medianCompletedMs, 400);
  assert.equal(r.totals.failedAttempts, 2);
  assert.equal(r.totals.uniqueCompletedDocuments, 1);
  assert.deepEqual(r.impact.projectedHours, { min: 14, max: 38 });
  assert.equal(r.models.length, 2);
});
test("FP uses latest labels, separates automatic review and excludes pending or unclassified rejects", () => {
  const r = aggregateMetrics(
    [a("A"), a("B")],
    [],
    [
      {
        analysisId: "A",
        threatId: "T1",
        decision: "rejected",
        classification: "false_positive",
        evaluationMethod: "codex_development",
      },
      {
        analysisId: "A",
        threatId: "T1",
        decision: "confirmed",
        classification: "true_positive",
        evaluationMethod: "human",
      },
      {
        analysisId: "A",
        threatId: "T2",
        decision: "rejected",
        classification: "false_positive",
        evaluationMethod: "human",
      },
      { analysisId: "A", threatId: "T3", decision: "rejected" },
      {
        analysisId: "B",
        threatId: "T1",
        decision: "rejected",
        classification: "false_positive",
        evaluationMethod: "codex_development",
      },
      {
        analysisId: "B",
        threatId: "MISSING",
        decision: "confirmed",
        evaluationMethod: "human",
      },
    ],
    DEFAULT_BASELINE,
  );
  assert.equal(r.quality.human.truePositives, 1);
  assert.equal(r.quality.human.falsePositives, 1);
  assert.equal(r.quality.human.precision, 0.5);
  assert.equal(r.quality.human.unclassifiedRejects, 1);
  assert.equal(r.quality.codex_development.falsePositives, 1);
  assert.equal(r.quality.codex_development.precision, 0);
  assert.equal(r.quality.pending, 2);
  assert.equal(r.quality.findings, 6);
});
test("an empty sample has no claimed quality or automatic speed", () => {
  const r = aggregateMetrics([], [], [], DEFAULT_BASELINE);
  assert.equal(r.quality.human.precision, null);
  assert.equal(r.quality.codex_development.fpProportion, null);
  assert.equal(r.totals.medianCompletedMs, null);
  assert.deepEqual(r.impact.projectedHours, { min: 0, max: 0 });
});
test("a false-positive label cannot confirm a finding and requires a recorded reason", () => {
  assert.equal(
    ReviewSchema.safeParse({
      decision: "confirmed",
      classification: "false_positive",
      reason: "Contradicted",
    }).success,
    false,
  );
  assert.equal(
    ReviewSchema.safeParse({
      decision: "rejected",
      classification: "false_positive",
      reason: "",
    }).success,
    false,
  );
  assert.equal(
    ReviewSchema.safeParse({
      decision: "rejected",
      classification: "false_positive",
      reason: "The API already checks ownership.",
      evaluationMethod: "codex_development",
    }).success,
    true,
  );
});
