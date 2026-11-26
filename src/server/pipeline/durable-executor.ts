import { claimAssigned } from "../repositories/execution-leases";
import * as repo from "../repositories/sqlite";
import { run } from "./runner";
import { watchCancellation } from "./worker-status";
import { PipelineYield, QuotaWait } from "./control";

export async function executeAssigned(id: string, token: string) {
  const claimed = await claimAssigned(id, token);
  if (claimed.kind !== "claimed") return { kind: claimed.kind, delayMs: 5000 };
  const controller = new AbortController();
  const stop = watchCancellation(id, controller, 3000, token);
  try {
    await run(claimed.analysis, controller.signal, undefined, {
      maxNewCalls: 1,
    });
  } catch (error) {
    const current = await repo.get(id);
    if (current?.status === "running" && current.executionToken === token) {
      if (error instanceof PipelineYield || error instanceof QuotaWait) {
        current.status = "queued";
        current.error = null;
        if (error instanceof QuotaWait) {
          current.waitingForQuotaUntil = Date.now() + error.delayMs;
          current.waitingForStage = error.stageName;
        }
        await repo.save(current, "running");
        return {
          kind: "continue" as const,
          delayMs: error instanceof QuotaWait ? error.delayMs : 1000,
        };
      }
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
  return { kind: "finished" as const, delayMs: 0 };
}
