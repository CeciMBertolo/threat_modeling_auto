import { z } from "zod";

export const RfcDocumentSchema = z.object({
  name: z.string().trim().min(1).max(180),
  format: z.enum(["pdf", "markdown"]),
  content: z.string().trim().min(40).max(50_000),
});

export const SystemInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(20).max(3000),
  surface: z.enum(["web", "api", "mobile", "llm", "internal"]),
  dataClassification: z.enum(["public", "internal", "confidential", "restricted"]),
  internetExposed: z.boolean(),
  authentication: z.string().trim().min(2).max(200),
  components: z.string().trim().min(5).max(1200),
  rfc: RfcDocumentSchema,
});

export const SeveritySchema = z.enum(["critical", "high", "medium", "low"]);
export const StrideSchema = z.enum(["Spoofing", "Tampering", "Repudiation", "Information Disclosure", "Denial of Service", "Elevation of Privilege"]);

export const RedFindingSchema = z.object({
  id: z.string(), title: z.string().max(140), category: StrideSchema, severity: SeveritySchema,
  likelihood: z.number().int().min(1).max(5), impact: z.number().int().min(1).max(5),
  description: z.string().max(500), attackPath: z.array(z.string().max(180)).min(2).max(3), evidence: z.array(z.string().max(300)).min(1).max(2),
});
export const RedTeamResultSchema = z.object({ findings: z.array(RedFindingSchema).min(1).max(5) });
export const BlueFindingSchema = RedFindingSchema.extend({
  mitigations: z.array(z.string().max(220)).min(1).max(2), controls: z.array(z.string().max(100)).min(1).max(2), residualRisk: SeveritySchema,
});
export const BlueTeamResultSchema = z.object({ findings: z.array(BlueFindingSchema).max(5), reviewNotes: z.array(z.string().max(220)).max(3) });
export const ThreatModelReportSchema = z.object({
  id: z.string(), createdAt: z.string(), system: SystemInputSchema,
  posture: z.enum(["critical", "elevated", "moderate", "controlled"]),
  score: z.number().int().min(0).max(100), summary: z.string(), findings: z.array(BlueFindingSchema), reviewNotes: z.array(z.string()),
});

export type SystemInput = z.infer<typeof SystemInputSchema>;
export type RedTeamResult = z.infer<typeof RedTeamResultSchema>;
export type BlueTeamResult = z.infer<typeof BlueTeamResultSchema>;
export type ThreatModelReport = z.infer<typeof ThreatModelReportSchema>;
