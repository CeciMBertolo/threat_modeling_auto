import { claimAssigned } from "../repositories/execution-leases";
import * as repo from "../repositories/sqlite";
import { run } from "./runner";
import { watchCancellation } from "./worker-status";

export async function executeAssigned(id: string, token: string) {
  const claimed = await claimAssigned(id, token);
  if (claimed.kind !== "claimed") return claimed.kind;
  const controller = new AbortController();
  const stop = watchCancellation(id, controller, 3000, token);
  try {
    await run(claimed.analysis, controller.signal);
  } catch (error) {
    const current = await repo.get(id);
    if (current?.status === "running" && current.executionToken === token) {
      current.status = controller.signal.aborted ? "cancelled" : "failed";
      current.error =
        error instanceof Error
          ? error.message.slice(0, 1000)
          : "Analysis failed";
      await repo.save(current, "running");
    }
  } finally {
    stop();
  }
  return "finished" as const;
}
