import { db } from "./sqlite";
import { GROQ_QUOTA } from "../../shared/quota";
export async function reserveProviderQuota(
  reservationId: string,
  tokens: number,
  now = Date.now(),
) {
  if (
    !Number.isInteger(tokens) ||
    tokens < 1 ||
    tokens > GROQ_QUOTA.tokensPerCall
  )
    throw Error("Invalid quota reservation");
  const c = await db();
  // Backfill real requests made before the limiter existed. Reservation IDs match
  // stage attempt IDs so completed requests never count twice on a later read.
  const result = await c.batch(
    [
      {
        sql: "INSERT OR IGNORE INTO provider_quota VALUES ('groq',0,'')",
        args: [],
      },
      {
        sql: "INSERT OR IGNORE INTO provider_reservations(id,provider,created_at,tokens) SELECT 'step:'||s.analysis_id||':'||s.name||':'||s.attempt,'groq',CAST(strftime('%s',s.started_at) AS INTEGER)*1000,CASE WHEN s.usage IS NULL THEN ? ELSE COALESCE(json_extract(s.usage,'$.inputTokens'),?)+COALESCE(json_extract(s.usage,'$.outputTokens'),0) END FROM steps s WHERE s.status!='running' AND CAST(strftime('%s',s.started_at) AS INTEGER)*1000>=? AND (s.usage IS NULL OR json_extract(s.usage,'$.provider')='groq')",
        args: [
          GROQ_QUOTA.tokensPerCall,
          GROQ_QUOTA.tokensPerCall,
          now - GROQ_QUOTA.rollingDayMs,
        ],
      },
      {
        sql: "UPDATE provider_quota SET next_at=MAX(next_at,COALESCE((SELECT MAX(created_at)+? FROM provider_reservations WHERE provider='groq'),0)) WHERE provider='groq'",
        args: [GROQ_QUOTA.spacingMs],
      },
      {
        sql: "UPDATE provider_quota SET next_at=?,lease=? WHERE provider='groq' AND next_at<=? AND (SELECT COALESCE(SUM(tokens),0) FROM provider_reservations WHERE provider='groq' AND created_at>=?)+?<=?",
        args: [
          now + 120000,
          reservationId,
          now,
          now - GROQ_QUOTA.rollingDayMs,
          tokens,
          GROQ_QUOTA.rollingDayTokens,
        ],
      },
      {
        sql: "INSERT OR IGNORE INTO provider_reservations(id,provider,created_at,tokens) SELECT ?,'groq',?,? WHERE EXISTS (SELECT 1 FROM provider_quota WHERE provider='groq' AND lease=?)",
        args: [reservationId, now, tokens, reservationId],
      },
    ],
    "write",
  );
  if (result[3].rowsAffected === 1)
    return { acquired: true as const, delayMs: 0 };
  const info = (
    await c.execute({
      sql: "SELECT next_at,(SELECT COALESCE(SUM(tokens),0) FROM provider_reservations WHERE provider='groq' AND created_at>=?) AS total,(SELECT MIN(created_at) FROM provider_reservations WHERE provider='groq' AND created_at>=?) AS oldest FROM provider_quota WHERE provider='groq'",
      args: [now - GROQ_QUOTA.rollingDayMs, now - GROQ_QUOTA.rollingDayMs],
    })
  ).rows[0];
  const daily = Number(info.total) + tokens > GROQ_QUOTA.rollingDayTokens;
  const until = daily
    ? Number(info.oldest) + GROQ_QUOTA.rollingDayMs + 5000
    : Number(info.next_at) + 1000;
  return {
    acquired: false as const,
    delayMs: Math.max(1000, until - now),
    daily,
  };
}
export async function finishProviderQuota(
  reservationId: string,
  now = Date.now(),
) {
  await (
    await db()
  ).execute({
    sql: "UPDATE provider_quota SET next_at=? WHERE provider='groq' AND lease=?",
    args: [now + GROQ_QUOTA.spacingMs, reservationId],
  });
}
export async function deferProviderQuota(delayMs: number, now = Date.now()) {
  await (
    await db()
  ).execute({
    sql: "INSERT INTO provider_quota VALUES ('groq',?,'') ON CONFLICT(provider) DO UPDATE SET next_at=MAX(next_at,excluded.next_at)",
    args: [now + Math.max(75000, delayMs + 5000)],
  });
}
