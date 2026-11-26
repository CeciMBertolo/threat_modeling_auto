import { z } from "zod";
export const BaselineSchema = z
  .object({
    hoursPerDay: z.number().min(1).max(24),
    manualDaysMin: z.number().min(0.25).max(60),
    manualDaysMax: z.number().min(0.25).max(60),
    tmsPerSprintMin: z.number().int().min(1).max(100),
    tmsPerSprintMax: z.number().int().min(1).max(100),
    humanHoursPerTm: z.number().min(0).max(500),
  })
  .refine((x) => x.manualDaysMax >= x.manualDaysMin, {
    message: "El máximo de días debe ser mayor o igual al mínimo.",
    path: ["manualDaysMax"],
  })
  .refine((x) => x.tmsPerSprintMax >= x.tmsPerSprintMin, {
    message: "El máximo de TM por sprint debe ser mayor o igual al mínimo.",
    path: ["tmsPerSprintMax"],
  });
export type Baseline = z.infer<typeof BaselineSchema>;
export const DEFAULT_BASELINE: Baseline = {
  hoursPerDay: 8,
  manualDaysMin: 2,
  manualDaysMax: 5,
  tmsPerSprintMin: 2,
  tmsPerSprintMax: 3,
  humanHoursPerTm: 2,
};
export function estimateImpact(input: Baseline, completedDocuments: number) {
  const b = BaselineSchema.parse(input);
  const manualMin = b.manualDaysMin * b.hoursPerDay,
    manualMax = b.manualDaysMax * b.hoursPerDay;
  const perTm = {
    min: manualMin - b.humanHoursPerTm,
    max: manualMax - b.humanHoursPerTm,
  };
  const sprint = [
    perTm.min * b.tmsPerSprintMin,
    perTm.min * b.tmsPerSprintMax,
    perTm.max * b.tmsPerSprintMin,
    perTm.max * b.tmsPerSprintMax,
  ];
  return {
    manualHours: { min: manualMin, max: manualMax },
    perTm,
    sprint: { min: Math.min(...sprint), max: Math.max(...sprint) },
    percentage: {
      min: 100 * (1 - b.humanHoursPerTm / manualMin),
      max: 100 * (1 - b.humanHoursPerTm / manualMax),
    },
    completedDocuments,
    projectedHours: {
      min: perTm.min * completedDocuments,
      max: perTm.max * completedDocuments,
    },
  };
}
export type MetricAnalysis = {
  id: string;
  title: string;
  status: string;
  documentHash: string;
  strategy: string;
  createdAt: string;
  threatIds: string[];
};
export type MetricStep = {
  analysisId: string;
  name: string;
  status: string;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  provider: string;
  model: string;
};
export type MetricReview = {
  analysisId: string;
  threatId: string;
  decision: string;
  classification?: string;
  evaluationMethod?: string;
};
const bucket = () => ({
  truePositives: 0,
  falsePositives: 0,
  unclassifiedRejects: 0,
});
export function aggregateMetrics(
  analyses: MetricAnalysis[],
  steps: MetricStep[],
  reviews: MetricReview[],
  baseline: Baseline,
) {
  const completed = analyses.filter((a) => a.status === "completed");
  const uniqueDocuments = new Set(completed.map((a) => a.documentHash || a.id))
    .size;
  const byAnalysis = new Map<
    string,
    {
      attempts: number;
      durationMs: number;
      inputTokens: number;
      outputTokens: number;
      unknownUsage: number;
    }
  >();
  const byModel = new Map<
    string,
    {
      provider: string;
      model: string;
      attempts: number;
      durationMs: number;
      inputTokens: number;
      outputTokens: number;
      unknownUsage: number;
    }
  >();
  let inputTokens = 0,
    outputTokens = 0,
    unknownUsage = 0,
    durationMs = 0,
    failedAttempts = 0;
  for (const s of steps) {
    const missing = Number(s.inputTokens === null || s.outputTokens === null);
    const i = s.inputTokens ?? 0,
      o = s.outputTokens ?? 0;
    inputTokens += i;
    outputTokens += o;
    unknownUsage += missing;
    durationMs += s.durationMs;
    if (["failed", "cancelled", "interrupted"].includes(s.status))
      failedAttempts++;
    const a = byAnalysis.get(s.analysisId) || {
      attempts: 0,
      durationMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      unknownUsage: 0,
    };
    a.attempts++;
    a.durationMs += s.durationMs;
    a.inputTokens += i;
    a.outputTokens += o;
    a.unknownUsage += missing;
    byAnalysis.set(s.analysisId, a);
    const key = JSON.stringify([s.provider, s.model]);
    const m = byModel.get(key) || {
      provider: s.provider,
      model: s.model,
      attempts: 0,
      durationMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      unknownUsage: 0,
    };
    m.attempts++;
    m.durationMs += s.durationMs;
    m.inputTokens += i;
    m.outputTokens += o;
    m.unknownUsage += missing;
    byModel.set(key, m);
  }
  const times = completed
    .map((a) => byAnalysis.get(a.id)?.durationMs)
    .filter((n): n is number => n !== undefined)
    .sort((a, b) => a - b);
  const medianMs = times.length
    ? (times[Math.floor((times.length - 1) / 2)] +
        times[Math.floor(times.length / 2)]) /
      2
    : null;
  const latest = new Map(
    reviews.map((r) => [JSON.stringify([r.analysisId, r.threatId]), r]),
  );
  const quality = { human: bucket(), codex_development: bucket() };
  let findings = 0,
    pending = 0,
    fullyReviewedRuns = 0;
  for (const a of completed) {
    let reviewed = 0;
    for (const threatId of new Set(a.threatIds)) {
      findings++;
      const r = latest.get(JSON.stringify([a.id, threatId]));
      if (!r || r.decision === "pending" || r.classification === "uncertain") {
        pending++;
        continue;
      }
      const group =
        r.evaluationMethod === "codex_development"
          ? quality.codex_development
          : quality.human;
      if (r.decision === "rejected" && r.classification === "false_positive")
        group.falsePositives++;
      else if (
        r.decision === "confirmed" &&
        r.classification !== "false_positive"
      )
        group.truePositives++;
      else group.unclassifiedRejects++;
      reviewed++;
    }
    if (a.threatIds.length > 0 && reviewed === new Set(a.threatIds).size)
      fullyReviewedRuns++;
  }
  const summarize = (g: ReturnType<typeof bucket>) => ({
    ...g,
    classified: g.truePositives + g.falsePositives,
    precision:
      g.truePositives + g.falsePositives
        ? g.truePositives / (g.truePositives + g.falsePositives)
        : null,
    fpProportion:
      g.truePositives + g.falsePositives
        ? g.falsePositives / (g.truePositives + g.falsePositives)
        : null,
  });
  return {
    totals: {
      analyses: analyses.length,
      completed: completed.length,
      uniqueCompletedDocuments: uniqueDocuments,
      fullyReviewedRuns,
      attempts: steps.length,
      failedAttempts,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      unknownUsage,
      durationMs,
      medianCompletedMs: medianMs,
      completedWithTiming: times.length,
    },
    states: analyses.reduce<Record<string, number>>(
      (all, a) => ({ ...all, [a.status]: (all[a.status] || 0) + 1 }),
      {},
    ),
    quality: {
      findings,
      pending,
      human: summarize(quality.human),
      codex_development: summarize(quality.codex_development),
    },
    impact: estimateImpact(baseline, uniqueDocuments),
    baseline,
    models: [...byModel.values()],
    cases: [...analyses]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30)
      .map((a) => ({ ...a, stats: byAnalysis.get(a.id) || null })),
  };
}
export type ToolMetrics = ReturnType<typeof aggregateMetrics>;
