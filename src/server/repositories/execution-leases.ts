import { db, get, save } from "./sqlite";
export async function assignExecution(id: string) {
  const token = crypto.randomUUID();
  const result = await (
    await db()
  ).execute({
    sql: "INSERT INTO execution_leases(analysis_id,token,updated_at) SELECT id,?,? FROM analyses WHERE id=? AND status='queued' ON CONFLICT(analysis_id) DO UPDATE SET token=excluded.token,updated_at=excluded.updated_at",
    args: [token, Date.now(), id],
  });
  if (!result.rowsAffected) throw Error("Analysis is no longer queued");
  return token;
}
export async function executionState(id: string) {
  const row = (
    await (
      await db()
    ).execute({
      sql: "SELECT a.status,l.token FROM analyses a LEFT JOIN execution_leases l ON l.analysis_id=a.id WHERE a.id=?",
      args: [id],
    })
  ).rows[0];
  return row
    ? {
        status: String(row.status),
        token: row.token ? String(row.token) : null,
      }
    : null;
}
export async function claimAssigned(id: string, token: string) {
  const result = await (
    await db()
  ).execute({
    sql: "UPDATE analyses SET status='running',updated_at=? WHERE id=? AND status='queued' AND EXISTS (SELECT 1 FROM execution_leases WHERE analysis_id=analyses.id AND token=?) AND NOT EXISTS (SELECT 1 FROM analyses WHERE status='running') RETURNING id",
    args: [new Date().toISOString(), id, token],
  });
  if (result.rows.length)
    return { kind: "claimed" as const, analysis: (await get(id))! };
  const state = await executionState(id);
  return {
    kind:
      state?.status === "queued" && state.token === token
        ? ("busy" as const)
        : ("obsolete" as const),
  };
}
export async function interruptAssigned(
  id: string,
  token: string,
  message = "La ejecución fue interrumpida. Podés reanudar desde los checkpoints.",
) {
  const a = await get(id);
  if (
    !a ||
    a.executionToken !== token ||
    !["queued", "running"].includes(a.status)
  )
    return;
  const previous = a.status;
  a.status = "interrupted";
  a.error = message;
  await save(a, previous);
  await (
    await db()
  ).execute({
    sql: "UPDATE steps SET status='interrupted',error='Execution interrupted before response',duration_ms=MAX(duration_ms,CAST((julianday('now')-julianday(started_at))*86400000 AS INTEGER),0) WHERE analysis_id=? AND status='running' AND EXISTS (SELECT 1 FROM execution_leases WHERE analysis_id=? AND token=?)",
    args: [id, id, token],
  });
}
