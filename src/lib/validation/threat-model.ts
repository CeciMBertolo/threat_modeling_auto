import type { BlueTeamResult } from "@/domain/threat-model/schemas";
const weight = { critical: 25, high: 18, medium: 10, low: 4 } as const;
export function dedupeAndScore(result: BlueTeamResult) {
  const seen = new Set<string>();
  const findings = result.findings.filter((finding) => { const key = `${finding.category}:${finding.title}`.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => weight[b.severity] - weight[a.severity]);
  const score = Math.min(100, findings.reduce((sum, item) => sum + weight[item.severity], 0));
  const posture = score >= 70 ? "critical" : score >= 45 ? "elevated" : score >= 20 ? "moderate" : "controlled";
  return { findings, score, posture } as const;
}
