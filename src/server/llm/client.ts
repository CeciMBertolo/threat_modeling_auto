import http from "node:http";
import https from "node:https";
import { z } from "zod";
import { getEncoding } from "js-tiktoken";
import { groqOutputAllowance } from "../../shared/quota";
import type { Usage } from "../../shared/schemas";
export const provider = () => process.env.LLM_PROVIDER || "ollama";
export const modelName = () => process.env.LLM_MODEL || "qwen3:1.7b";
export const outputBudget = () => (provider() === "groq" ? 4000 : 2400);
export const runTokenBudget = (twoRounds: boolean) =>
  provider() === "groq"
    ? twoRounds
      ? 90000
      : 60000
    : twoRounds
      ? 50000
      : 30000;
export type ModelReply = { text: string; usage: Usage; truncated?: boolean };
let tokenizer: ReturnType<typeof getEncoding> | undefined;
export function groqTokenPlan(
  system: string,
  input: unknown,
  schema: z.ZodType,
) {
  tokenizer ??= getEncoding("o200k_base");
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" });
  const material =
    system +
    "\nRequired output JSON schema (reference, not input data):\n" +
    JSON.stringify(jsonSchema) +
    JSON.stringify(input) +
    JSON.stringify(jsonSchema);
  const inputTokens = Math.ceil(tokenizer.encode(material).length * 1.12) + 256;
  const outputTokens = groqOutputAllowance(inputTokens);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}
export type Invoke = (
  system: string,
  input: unknown,
  schema: z.ZodType,
  signal: AbortSignal,
) => Promise<ModelReply>;
export class ProviderHttpError extends Error {
  constructor(
    public status: number,
    public retryAfterMs: number,
    code?: string,
    public quotaScope?: string,
  ) {
    super(
      `LLM HTTP ${status}${code ? ` (${code})` : ""}; check provider credentials and availability.`,
    );
  }
}
export async function postJson(
  url: URL,
  payload: unknown,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const bytes = Buffer.from(JSON.stringify(payload));
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.request(
      url,
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Length": String(bytes.length),
        },
        signal,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 2_000_000)
            req.destroy(new Error("Provider response too large."));
          else chunks.push(chunk);
        });
        res.on("error", reject);
        res.on("end", () => {
          if (!res.statusCode || res.statusCode >= 300) {
            let code: string | undefined;
            let quotaScope: string | undefined;
            try {
              const providerError = JSON.parse(
                Buffer.concat(chunks).toString("utf8"),
              )?.error;
              const candidate = providerError?.code;
              if (typeof providerError?.message === "string")
                quotaScope = providerError.message.match(
                  /\((TPM|TPD|RPM|RPD)\)/,
                )?.[1];
              if (
                typeof candidate === "string" &&
                /^[A-Za-z0-9_.-]{1,80}$/.test(candidate)
              )
                code = candidate;
            } catch {}
            const retryAfterSeconds = Number(res.headers["retry-after"]);
            reject(
              new ProviderHttpError(
                res.statusCode || 502,
                Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
                  ? retryAfterSeconds * 1000
                  : 10000,
                code,
                quotaScope,
              ),
            );
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch {
            reject(new Error("Provider returned invalid JSON."));
          }
        });
      },
    );
    req.on("error", reject);
    req.end(bytes);
  });
}
const OllamaResponse = z.object({
  message: z.object({ content: z.string() }),
  prompt_eval_count: z.number().optional(),
  eval_count: z.number().optional(),
  done: z.boolean(),
  done_reason: z.string().optional(),
});
const CompatibleResponse = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullable() }),
        finish_reason: z.string().nullable().optional(),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
    })
    .optional(),
});
export const invoke: Invoke = async (system, input, schema, signal) => {
  const started = Date.now();
  const p = provider();
  const model = modelName();
  let reply: ModelReply;
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-7" });
  const groundedSystem =
    system +
    "\nRequired output JSON schema (reference, not input data):\n" +
    JSON.stringify(jsonSchema);
  if (p === "ollama") {
    const endpoint = new URL(
      process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
    );
    // Fixed server configuration only. Uploaded input cannot choose a destination or tools.
    endpoint.pathname = "/api/chat";
    const data = OllamaResponse.parse(
      await postJson(
        endpoint,
        {
          model,
          stream: false,
          think: false,
          format: jsonSchema,
          messages: [
            { role: "system", content: groundedSystem },
            { role: "user", content: JSON.stringify(input) },
          ],
          options: {
            temperature: 0,
            num_ctx: 16384,
            num_predict: 2400,
            num_thread: 2,
          },
          keep_alive: "5m",
        },
        {},
        signal,
      ),
    );
    if (!data.done || data.done_reason === "length")
      throw new Error(
        "LLM output truncated; reduce input or select a larger output budget.",
      );
    reply = {
      text: data.message.content,
      usage: {
        inputTokens: data.prompt_eval_count ?? null,
        outputTokens: data.eval_count ?? null,
        model,
        provider: p,
        durationMs: Date.now() - started,
      },
    };
  } else if (p === "groq" || p === "openai") {
    const token =
      p === "groq" ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY;
    if (!token) throw new Error(`Configure the ${p} API key on the server.`);
    const url = new URL(
      p === "groq"
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://api.openai.com/v1/chat/completions",
    );
    const data = CompatibleResponse.parse(
      await postJson(
        url,
        {
          model,
          temperature: 0,
          max_completion_tokens:
            p === "groq"
              ? groqTokenPlan(system, input, schema).outputTokens
              : outputBudget(),
          ...(p === "groq" && model.startsWith("openai/gpt-oss-")
            ? { reasoning_effort: "low" }
            : {}),
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "academic_tm",
              strict: false,
              schema: jsonSchema,
            },
          },
          messages: [
            { role: "system", content: groundedSystem },
            { role: "user", content: JSON.stringify(input) },
          ],
        },
        { Authorization: `Bearer ${token}` },
        signal,
      ),
    );
    reply = {
      truncated: data.choices[0].finish_reason === "length",
      text: data.choices[0].message.content || "",
      usage: {
        inputTokens: data.usage?.prompt_tokens ?? null,
        outputTokens: data.usage?.completion_tokens ?? null,
        model,
        provider: p,
        durationMs: Date.now() - started,
      },
    };
  } else throw new Error("Unsupported LLM_PROVIDER.");
  return reply;
};
