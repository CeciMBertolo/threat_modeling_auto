import { z } from "zod";
export const VERSION = "academic-v1";
const text = z.string().trim().min(1).max(1200);
const ref = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/);
export const Strategy = z.enum(["single", "stride", "debate"]);
export const ConfigSchema = z.object({
  strategy: Strategy.default("debate"),
  rounds: z.union([z.literal(1), z.literal(2)]).default(1),
});
export type Config = z.infer<typeof ConfigSchema>;
export const ChunkSchema = z.object({
  id: ref,
  text: z.string().min(1),
  offset: z.number().int().nonnegative(),
});
export type Chunk = z.infer<typeof ChunkSchema>;
const entity = (prefix: string) =>
  z.object({
    id: z.string().regex(new RegExp(`^${prefix}[1-9][0-9]?$`)),
    name: z.string().min(1).max(100),
    description: text,
    evidenceIds: z.array(ref).min(1).max(8),
  });
export const ArchitectureSchema = z.object({
  system: z.string().min(2).max(120),
  summary: text,
  components: z.array(entity("C")).min(1).max(12),
  actors: z.array(entity("A")).max(8),
  assets: z.array(entity("S")).max(8),
  flows: z
    .array(
      z.object({
        id: z.string().regex(/^F[1-9][0-9]?$/),
        from: z.string().regex(/^[CA][1-9][0-9]?$/),
        to: z.string().regex(/^[CA][1-9][0-9]?$/),
        data: text,
        evidenceIds: z.array(ref).min(1).max(8),
      }),
    )
    .max(12),
  trustBoundaries: z.array(entity("B")).max(8),
  controls: z.array(entity("K")).max(8),
  assumptions: z.array(text).max(8),
  questions: z.array(text).max(8),
});
export type Architecture = z.infer<typeof ArchitectureSchema>;
export const Stride = z.enum([
  "Spoofing",
  "Tampering",
  "Repudiation",
  "Information Disclosure",
  "Denial of Service",
  "Elevation of Privilege",
]);
export const DreadSchema = z.object({
  damage: z.number().int().min(0).max(10),
  reproducibility: z.number().int().min(0).max(10),
  exploitability: z.number().int().min(0).max(10),
  affectedUsers: z.number().int().min(0).max(10),
  discoverability: z.number().int().min(0).max(10),
});
export const ThreatSchema = z.object({
  id: ref,
  title: z.string().min(3).max(160),
  category: Stride,
  componentIds: z.array(ref).min(1).max(6),
  evidenceIds: z.array(ref).min(1).max(6),
  scenario: text,
  prerequisites: z.array(text).min(1).max(4),
  impact: text,
  mitigation: text,
  assumptions: z.array(text).max(4),
  sourceIds: z.array(ref).max(3),
  dread: DreadSchema,
});
export type Threat = z.infer<typeof ThreatSchema>;
export const ThreatsSchema = z.object({
  threats: z.array(ThreatSchema).max(12),
  notes: z.array(text).max(6),
});
export const DebateSchema = z.object({
  observations: z
    .array(
      z.object({
        threatId: ref,
        assessment: z.enum(["supported", "uncertain", "unsupported"]),
        reasoning: text,
        proposal: text,
        evidenceIds: z.array(ref).max(6),
      }),
    )
    .max(12),
  summary: text,
});
export type Debate = z.infer<typeof DebateSchema>;
export const SynthesisSchema = z.object({
  decisions: z
    .array(
      z.object({
        threatId: ref,
        decision: z.enum(["keep", "uncertain", "reject"]),
        reasoning: text,
        mitigation: text,
      }),
    )
    .max(12),
  summary: text,
});
export type Synthesis = z.infer<typeof SynthesisSchema>;
export const ReviewSchema = z
  .object({
    decision: z.enum(["confirmed", "rejected", "pending"]),
    reason: z.string().trim().min(3).max(1200),
    mitigation: z.string().trim().min(3).max(1200).optional(),
    category: Stride.optional(),
    title: z.string().trim().min(3).max(160).optional(),
    classification: z
      .enum(["true_positive", "false_positive", "uncertain"])
      .optional(),
    evaluationMethod: z.enum(["human", "codex_development"]).optional(),
  })
  .refine(
    (r) => r.classification !== "false_positive" || r.decision === "rejected",
    {
      message: "Un falso positivo debe estar rechazado.",
      path: ["classification"],
    },
  )
  .refine(
    (r) => r.classification !== "true_positive" || r.decision === "confirmed",
    {
      message: "Un hallazgo sustentado debe estar confirmado.",
      path: ["classification"],
    },
  );
export type Review = z.infer<typeof ReviewSchema> & {
  threatId: string;
  createdAt: string;
  reviewerId?: string;
  reviewerUsername?: string;
};
export type Usage = {
  inputTokens: number | null;
  outputTokens: number | null;
  model: string;
  provider: string;
  durationMs: number;
};
export type Step = {
  name: string;
  status: string;
  attempt: number;
  startedAt: string;
  durationMs: number;
  usage: Usage | null;
  error: string | null;
  output?: unknown;
};
export type Knowledge = {
  id: string;
  title: string;
  url: string;
  section: string;
  version: string;
  retrievedAt: string;
  license: string;
  text: string;
  keywords: string[];
  hash: string;
};
export type Analysis = {
  waitingForQuotaUntil?: number;
  waitingForStage?: string;
  executionToken?: string;
  demo?: {
    kind: "synthetic";
    business: string;
    architectureSource: "authored_reference";
  };
  parentId?: string;
  id: string;
  title: string;
  status:
    | "queued"
    | "running"
    | "awaiting_confirmation"
    | "completed"
    | "failed"
    | "interrupted"
    | "cancelled";
  phase: "extract" | "analyze";
  createdAt: string;
  updatedAt: string;
  documentHash: string;
  chunks: Chunk[];
  architecture: Architecture | null;
  config: Config;
  architectureVersion: number;
  fingerprint: string;
  threats: Threat[];
  synthesis: Synthesis | null;
  debates: { round: number; red: Debate; blue: Debate }[];
  knowledge: Knowledge[];
  error: string | null;
  steps: Step[];
  reviews: Review[];
};
