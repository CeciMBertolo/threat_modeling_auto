import { readFile, writeFile } from "node:fs/promises";
import { score } from "../src/shared/scoring";
import type { Analysis } from "../src/shared/schemas";
// Evaluate human, one-to-one matches. Never infer correctness from model confidence.
type Labels = {
  analysisId: string;
  referenceIds: string[];
  matches: { threatId: string; referenceId: string }[];
  validExtraIds: string[];
  actionableIds: string[];
};
const [reportFile, labelsFile, outputFile] = process.argv.slice(2);
if (!reportFile || !labelsFile)
  throw new Error("Usage: pnpm evaluate report.json labels.json [output.json]");
const a = JSON.parse(await readFile(reportFile, "utf8")) as Analysis;
const labels = JSON.parse(await readFile(labelsFile, "utf8")) as Labels;
if (new Set(labels.referenceIds).size !== labels.referenceIds.length)
  throw new Error("Reference IDs must be unique.");
if (a.id !== labels.analysisId) throw new Error("Analysis ID mismatch.");
const ids = new Set(
  a.threats
    .filter(
      (t) =>
        a.synthesis?.decisions.find((d) => d.threatId === t.id)?.decision !==
        "reject",
    )
    .map((t) => t.id),
);
const threatIds = labels.matches.map((m) => m.threatId);
const referenceIds = labels.matches.map((m) => m.referenceId);
if (
  new Set(threatIds).size !== threatIds.length ||
  new Set(referenceIds).size !== referenceIds.length
)
  throw new Error("Matches must be one-to-one.");
if (
  threatIds.some((id) => !ids.has(id)) ||
  referenceIds.some((id) => !labels.referenceIds.includes(id))
)
  throw new Error("Unknown matched ID.");
if (
  new Set(labels.validExtraIds).size !== labels.validExtraIds.length ||
  labels.validExtraIds.some((id) => !ids.has(id) || threatIds.includes(id))
)
  throw new Error("Invalid extra threat IDs.");
const validIds = new Set([...threatIds, ...labels.validExtraIds]);
if (labels.actionableIds.some((id) => !validIds.has(id)))
  throw new Error("Unknown actionable threat.");
const tp = labels.matches.length,
  fp = ids.size - tp - labels.validExtraIds.length,
  fn = labels.referenceIds.length - tp;
const known = a.steps.filter((s) => s.usage);
const unknown = a.steps.filter(
  (s) =>
    !s.usage || s.usage.inputTokens === null || s.usage.outputTokens === null,
).length;
const metrics = {
  analysisId: a.id,
  strategy: a.config,
  completed: a.status === "completed",
  tp,
  fp,
  fn,
  validExtras: labels.validExtraIds.length,
  precision: ids.size ? (tp + labels.validExtraIds.length) / ids.size : null,
  referenceRecall: labels.referenceIds.length
    ? tp / labels.referenceIds.length
    : null,
  actionable: validIds.size
    ? new Set(labels.actionableIds).size / validIds.size
    : null,
  durationMs: a.steps.reduce((n, s) => n + s.durationMs, 0),
  inputTokens: known.reduce((n, s) => n + (s.usage?.inputTokens || 0), 0),
  outputTokens: known.reduce((n, s) => n + (s.usage?.outputTokens || 0), 0),
  unknownUsageAttempts: unknown,
  candidates: a.threats.map((t) => ({ id: t.id, ...score(t) })),
  caveat:
    "Human labels required. Small samples do not establish general superiority. Valid extras require adjudication and reference updates across all strategies.",
};
const json = JSON.stringify(metrics, null, 2);
if (outputFile) await writeFile(outputFile, json + "\n");
else console.log(json);
