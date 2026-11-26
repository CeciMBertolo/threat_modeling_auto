import type { Analysis } from "./schemas";
export type StageState =
  | "pending"
  | "running"
  | "completed"
  | "waiting"
  | "failed"
  | "skipped"
  | "reused";
export function executionPlan(a: Analysis) {
  const names = [
    "Architecture Parser",
    "Confirmación de arquitectura",
    "STRIDE Analyst",
  ];
  if (a.config.strategy === "debate")
    for (let i = 1; i <= a.config.rounds; i++)
      names.push(`Red Team · ${i}`, `Blue Team · ${i}`);
  if (a.config.strategy !== "single") names.push("Synthesis");
  names.push("Resultado final");
  return names.map((name) => {
    const logIndex = a.steps.findLastIndex((s) => s.name === name),
      last = a.steps[logIndex];
    let state: StageState = "pending";
    if (name === "Confirmación de arquitectura")
      state =
        a.architectureVersion > 0
          ? "completed"
          : a.status === "awaiting_confirmation"
            ? "waiting"
            : "pending";
    else if (name === "Resultado final")
      state = a.status === "completed" ? "completed" : "pending";
    else if (last)
      state =
        last.status === "completed"
          ? "completed"
          : last.status === "running"
            ? "running"
            : last.status === "quota_wait"
              ? "waiting"
              : "failed";
    else if (
      name === "Architecture Parser" &&
      a.parentId &&
      a.architectureVersion > 0
    )
      state = "reused";
    else if (
      a.status === "completed" &&
      a.threats.length === 0 &&
      name !== "STRIDE Analyst"
    )
      state = "skipped";
    if (a.status === "queued" && a.waitingForStage === name) state = "waiting";
    return {
      name,
      state,
      logIndex,
      attempts: a.steps.filter((s) => s.name === name).length,
      durationMs: last?.durationMs ?? null,
    };
  });
}
