import type { SystemInput, ThreatModelReport } from "@/domain/threat-model/schemas";

export type AnalysisEconomics = {
  inputTokens: number;
  outputTokens: number;
  aiCostUsd: number;
  estimatedImpactUsd: number;
};

const impactBySeverity = { critical: 250_000, high: 100_000, medium: 25_000, low: 5_000 } as const;

export function estimateAnalysisEconomics(system: SystemInput, findings: ThreatModelReport["findings"]): AnalysisEconomics {
  const inputTokens = Math.ceil((system.rfc.content.length * 2.4) / 4);
  const outputTokens = Math.max(700, findings.length * 520);
  const aiCostUsd = (inputTokens / 1_000_000) * 0.15 + (outputTokens / 1_000_000) * 0.60;
  const estimatedImpactUsd = findings.reduce((total, finding) => total + impactBySeverity[finding.severity] * (finding.likelihood / 5) * (finding.impact / 5), 0);
  return { inputTokens, outputTokens, aiCostUsd: Number(aiCostUsd.toFixed(6)), estimatedImpactUsd: Math.round(estimatedImpactUsd) };
}
