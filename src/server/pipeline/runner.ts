import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { z } from "zod";
import { PipelineYield, QuotaWait } from "./control";
import {
  reserveProviderQuota,
  deferProviderQuota,
  finishProviderQuota,
} from "../repositories/provider-quota";
import {
  ArchitectureSchema,
  ThreatsSchema,
  DebateSchema,
  SynthesisSchema,
  VERSION,
  type Analysis,
  type Step,
  type Usage,
} from "../../shared/schemas";
import * as repo from "../repositories/sqlite";
import {
  validateArchitecture,
  validateThreats,
  deduplicate,
  hash,
} from "../domain/rules";
import { corpusVersion } from "../knowledge/retriever";
import {
  invoke,
  modelName,
  provider,
  outputBudget,
  runTokenBudget,
  groqTokenPlan,
  ProviderHttpError,
  type Invoke,
} from "../llm/client";
import { prompts, PROMPT_VERSION } from "./prompts";
export const fingerprint = () =>
  hash({
    version: VERSION,
    prompts: PROMPT_VERSION,
    corpus: corpusVersion,
    model: modelName(),
    provider: provider(),
  });
export async function run(
  a: Analysis,
  signal: AbortSignal,
  call: Invoke = invoke,
  options: { maxNewCalls?: number } = {},
) {
  if (a.fingerprint !== fingerprint())
    throw new Error(
      "Configuration changed: create a new analysis; checkpoints cannot be reused.",
    );
  let calls = a.steps.filter((s) => s.status !== "quota_wait").length;
  let newCalls = 0;
  let tokens = a.steps.reduce(
    (n, s) =>
      s.status === "quota_wait"
        ? n
        : n +
          (s.usage?.inputTokens ?? 2000) +
          (s.usage?.outputTokens ?? outputBudget()),
    0,
  );
  const tokenBudget = runTokenBudget(
    a.config.strategy === "debate" && a.config.rounds === 2,
  );
  const priorDurationMs = a.steps.reduce((n, s) => n + s.durationMs, 0);
  const started = Date.now();
  const maxMs = Number(process.env.RUN_TIMEOUT_MS || 3_600_000);
  async function stage<T>(
    name: string,
    schema: z.ZodType<T>,
    prompt: string,
    input: unknown,
    validate: (result: T) => void = () => {},
  ): Promise<T> {
    signal.throwIfAborted();
    const key = hash({
      fingerprint: a.fingerprint,
      architectureVersion: a.architectureVersion,
      config: a.config,
      input,
    });
    const saved = await repo.checkpoint(a.id, name, key);
    if (saved !== undefined) {
      const value = schema.parse(saved);
      validate(value);
      return value;
    }
    let feedback =
      [...a.steps]
        .reverse()
        .find((s) => s.name === name && s.status === "failed")?.error || "";
    const base = a.steps
      .filter((s) => s.name === name)
      .reduce((m, s) => Math.max(m, s.attempt), 0);
    for (let retry = 0; retry < 2; retry++) {
      signal.throwIfAborted();
      if (newCalls >= (options.maxNewCalls ?? Infinity))
        throw new PipelineYield();
      const invocationPrompt =
        prompt +
        (feedback
          ? `\nPrevious output failed validation: ${feedback}. Correct these exact errors; preserve valid evidence.`
          : "");
      const reservationId = `step:${a.id}:${name}:${base + retry + 1}`;
      if (call === invoke && provider() === "groq") {
        const plan = groqTokenPlan(invocationPrompt, input, schema);
        const reservation = await reserveProviderQuota(
          reservationId,
          plan.totalTokens,
        );
        if (!reservation.acquired)
          throw new QuotaWait(
            reservation.delayMs,
            name,
            reservation.daily
              ? "Presupuesto diario de seguridad; continúa cuando se libere cuota."
              : undefined,
          );
      }
      const estimatedInput = Math.ceil(
        (JSON.stringify(input).length +
          prompt.length +
          feedback.length +
          JSON.stringify(z.toJSONSchema(schema, { target: "draft-7" }))
            .length) /
          3,
      );
      if (provider() === "ollama" && estimatedInput + outputBudget() > 16384)
        throw new Error(
          "Local model context limit: reduce document/architecture size; input will not be silently truncated.",
        );
      if (
        ++calls > 16 ||
        tokens + estimatedInput + outputBudget() > tokenBudget ||
        priorDurationMs + Date.now() - started > maxMs
      )
        throw new Error(
          "Execution budget reached. Partial checkpoints preserved.",
        );
      const at = Date.now();
      newCalls++;
      delete a.waitingForQuotaUntil;
      delete a.waitingForStage;
      const step: Step = {
        name,
        attempt: base + retry + 1,
        status: "running",
        startedAt: new Date().toISOString(),
        durationMs: 0,
        usage: null,
        error: null,
      };
      await repo.recordStep(a.id, step, key);
      let usage: Usage | null = null;
      let rawOutput: string | undefined;
      try {
        const timeout = AbortSignal.timeout(
          Math.min(
            Number(process.env.LLM_TIMEOUT_MS || 900_000),
            maxMs - priorDurationMs - (Date.now() - started),
          ),
        );
        const response = await call(
          invocationPrompt,
          input,
          schema,
          AbortSignal.any([signal, timeout]),
        );
        usage = response.usage;
        rawOutput = response.text;
        tokens +=
          (usage.inputTokens ?? estimatedInput) +
          (usage.outputTokens ?? outputBudget());
        if (response.truncated)
          throw Error(
            "LLM output truncated; reduce context or select a larger provider quota.",
          );
        const value = schema.parse(JSON.parse(response.text));
        validate(value);
        signal.throwIfAborted();
        const current = await repo.get(a.id);
        if (
          current?.status !== "running" ||
          (a.executionToken && current.executionToken !== a.executionToken)
        )
          throw new Error("Analysis is no longer running.");
        await repo.recordStep(
          a.id,
          {
            ...step,
            status: "completed",
            durationMs: Date.now() - at,
            usage,
            output: value,
          },
          key,
        );
        if (call === invoke && provider() === "groq")
          await finishProviderQuota(reservationId).catch(() =>
            console.error(
              "[tm-quota] cooldown retained after finalize failure",
            ),
          );
        return value;
      } catch (e) {
        if (e instanceof ProviderHttpError && e.status === 429) {
          const delay = ["TPD", "RPD"].includes(e.quotaScope || "")
            ? Math.max(86400000, e.retryAfterMs)
            : e.retryAfterMs;
          await deferProviderQuota(delay);
          await repo.recordStep(
            a.id,
            {
              ...step,
              status: "quota_wait",
              durationMs: Date.now() - at,
              usage: null,
              error: null,
              output: {
                notice:
                  "El proveedor solicitó esperar cuota. Se reintentará automáticamente.",
                retryAfterMs: e.retryAfterMs,
              },
            },
            key,
          );
          throw new QuotaWait(
            Math.max(120000, delay + 5000),
            name,
            delay >= 86400000
              ? "Cuota diaria del proveedor; se esperará su renovación."
              : undefined,
          );
        }
        if (!usage) tokens += estimatedInput + outputBudget();
        const reason =
          e instanceof z.ZodError
            ? JSON.stringify(
                e.issues.map((i) => ({ path: i.path, message: i.message })),
              ).slice(0, 900)
            : e instanceof SyntaxError
              ? "Malformed JSON"
              : e instanceof Error
                ? e.message
                : "Provider error";
        // Validation messages contain field paths, never echo raw output or document bodies.
        feedback = reason.slice(0, 900);
        await repo.recordStep(
          a.id,
          {
            ...step,
            status: signal.aborted ? "cancelled" : "failed",
            durationMs: Date.now() - at,
            usage,
            error: feedback,
            ...(rawOutput
              ? { output: { invalidOutput: rawOutput.slice(0, 18000) } }
              : {}),
          },
          key,
        );
        if (signal.aborted || retry === 1)
          throw new Error(
            `${name}: ${signal.aborted ? "cancelled" : feedback}`,
          );
      }
    }
    throw new Error("Unreachable retry state.");
  }
  if (a.phase === "extract") {
    a.architecture = await stage(
      "Architecture Parser",
      ArchitectureSchema,
      prompts.extract,
      { chunks: a.chunks },
      (v) => validateArchitecture(v, a.chunks),
    );

    a.status = "awaiting_confirmation";
    a.error = null;
    await repo.save(a, "running");
    return;
  }
  if (!a.architecture) throw new Error("Confirm an architecture first.");
  validateArchitecture(a.architecture, a.chunks);
  const context = {
    architecture: a.architecture,
    chunks: a.chunks,
    sources: a.knowledge.map((k) => ({
      id: k.id,
      text: k.text,
      title: k.title,
      section: k.section,
    })),
  };
  const state = Annotation.Root({ id: Annotation<string> });
  const graph = new StateGraph(state)
    .addNode("stride", async () => {
      const result = await stage(
        "STRIDE Analyst",
        ThreatsSchema,
        prompts.stride,
        context,
        (v) =>
          validateThreats(
            v.threats,
            a.architecture!,
            a.chunks,
            a.knowledge.map((k) => k.id),
          ),
      );
      a.threats = deduplicate(result.threats);
      await repo.save(a, "running");
      return {};
    })
    .addNode("debate", async () => {
      a.debates = [];
      if (a.config.strategy !== "debate" || !a.threats.length) return {};
      for (let round = 1; round <= a.config.rounds; round++) {
        const input = {
          ...context,
          threats: a.threats,
          previousRounds: a.debates,
        };
        const validate = (value: z.infer<typeof DebateSchema>) => {
          const ids = value.observations.map((o) => o.threatId);
          if (
            ids.length !== a.threats.length ||
            new Set(ids).size !== ids.length ||
            ids.some((id) => !a.threats.some((t) => t.id === id))
          )
            throw new Error("Return every existing threat ID exactly once.");
          for (const o of value.observations)
            for (const id of o.evidenceIds)
              if (!a.chunks.some((c) => c.id === id))
                throw new Error(`Unknown debate evidence ${id}`);
        };
        const red = await stage(
          `Red Team · ${round}`,
          DebateSchema,
          prompts.red,
          input,
          validate,
        );
        const blue = await stage(
          `Blue Team · ${round}`,
          DebateSchema,
          prompts.blue,
          { ...input, red },
          validate,
        );
        a.debates.push({ round, red, blue });
        await repo.save(a, "running");
      }
      return {};
    })
    .addNode("synthesis", async () => {
      if (a.config.strategy === "single" || !a.threats.length) {
        a.synthesis = {
          decisions: a.threats.map((t) => ({
            threatId: t.id,
            decision: "uncertain",
            reasoning: "Sin síntesis independiente: estrategia de una llamada.",
            mitigation: t.mitigation,
          })),
          summary: a.threats.length
            ? "Generación directa; requiere revisión humana."
            : "No se propusieron amenazas. Esto no demuestra ausencia de riesgo.",
        };
        return {};
      }
      a.synthesis = await stage(
        "Synthesis",
        SynthesisSchema,
        prompts.synthesis,
        { ...context, threats: a.threats, debates: a.debates },
        (v) => {
          const ids = v.decisions.map((d) => d.threatId);
          if (
            ids.length !== a.threats.length ||
            new Set(ids).size !== ids.length ||
            ids.some((id) => !a.threats.some((t) => t.id === id))
          )
            throw new Error(
              "Synthesis must decide every existing threat ID exactly once.",
            );
        },
      );
      return {};
    })
    .addNode("persist", async () => {
      signal.throwIfAborted();
      a.status = "completed";
      a.error = null;
      await repo.save(a, "running");
      return {};
    })
    .addEdge(START, "stride")
    .addEdge("stride", "debate")
    .addEdge("debate", "synthesis")
    .addEdge("synthesis", "persist")
    .addEdge("persist", END)
    .compile();
  await graph.invoke({ id: a.id });
}
