import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { db } from "../src/server/repositories/sqlite";
import {
  reserveProviderQuota,
  finishProviderQuota,
  deferProviderQuota,
} from "../src/server/repositories/provider-quota";
import { GROQ_QUOTA, groqOutputAllowance } from "../src/shared/quota";
import {
  groqTokenPlan,
  postJson,
  ProviderHttpError,
} from "../src/server/llm/client";
import { createServer } from "node:http";
import { z } from "zod";
const directory = await mkdtemp(path.join(tmpdir(), "tm-quota-"));
process.env.DATABASE_URL = `file:${directory}/quota.sqlite`;
const c = await db();
await test("concurrent workers cannot reserve two Groq calls in the same time window", async () => {
  const now = Date.now(),
    results = await Promise.all([
      reserveProviderQuota("a", 6800, now),
      reserveProviderQuota("b", 6800, now),
    ]);
  assert.equal(results.filter((r) => r.acquired).length, 1);
  assert.equal(
    (await c.execute("SELECT COUNT(*) AS n FROM provider_reservations")).rows[0]
      .n,
    1,
  );
  const winner = results[0].acquired ? "a" : "b";
  await finishProviderQuota(winner, now + 3000);
  assert.equal(
    (await reserveProviderQuota("next", 6800, now + GROQ_QUOTA.spacingMs))
      .acquired,
    false,
  );
  assert.equal(
    (
      await reserveProviderQuota(
        "next",
        6800,
        now + 3000 + GROQ_QUOTA.spacingMs + 1001,
      )
    ).acquired,
    true,
  );
});
await test("rolling daily reservations stop new calls before the provider daily cap", async () => {
  await c.batch(
    ["DELETE FROM provider_reservations", "DELETE FROM provider_quota"],
    "write",
  );
  const now = Date.now();
  await c.batch(
    Array.from({ length: 22 }, (_, i) => ({
      sql: "INSERT INTO provider_reservations VALUES (?,'groq',?,?)",
      args: [`day-${i}`, now - 200000 - i, 6800],
    })),
    "write",
  );
  const next = await reserveProviderQuota("over-budget", 6800, now);
  assert.equal(next.acquired, false);
  if (!next.acquired) {
    assert.equal(next.daily, true);
    assert.ok(next.delayMs > 80000000);
  }
  assert.equal(
    (await c.execute("SELECT SUM(tokens) AS n FROM provider_reservations"))
      .rows[0].n,
    149600,
  );
});
await test("provider cooldown survives across processes and rejects oversized reservations", async () => {
  await c.batch(
    ["DELETE FROM provider_reservations", "DELETE FROM provider_quota"],
    "write",
  );
  const now = Date.now();
  await deferProviderQuota(180000, now);
  const next = await reserveProviderQuota("blocked", 1000, now + 10000);
  assert.equal(next.acquired, false);
  assert.ok(next.delayMs >= 175000);
  await assert.rejects(
    reserveProviderQuota("too-big", 8000, now),
    /Invalid quota/,
  );
});
test("request plan reserves prompt framing and bounds completion within the safe token allowance", () => {
  const plan = groqTokenPlan(
    "Return only JSON.",
    { text: "Architecture API with private database." },
    z.object({ answer: z.string() }),
  );
  assert.ok(plan.inputTokens > 256);
  assert.ok(plan.outputTokens <= 4000);
  assert.ok(plan.totalTokens <= 6800);
  assert.equal(groqOutputAllowance(5000), 1800);
  assert.throws(() => groqOutputAllowance(6500), /perfil seguro/);
});
c.close();
await test("provider retry headers and daily scope are preserved without exposing error bodies", async () => {
  const server = createServer((_req, res) => {
    res.writeHead(429, {
      "Content-Type": "application/json",
      "Retry-After": "17",
    });
    res.end(
      JSON.stringify({
        error: {
          code: "rate_limit_exceeded",
          message: "Limit reached (TPD); private organization details",
        },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  try {
    await assert.rejects(
      postJson(
        new URL(`http://127.0.0.1:${addr.port}`),
        {},
        {},
        new AbortController().signal,
      ),
      (error: unknown) =>
        error instanceof ProviderHttpError &&
        error.status === 429 &&
        error.retryAfterMs === 17000 &&
        error.quotaScope === "TPD" &&
        !error.message.includes("organization"),
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
});
