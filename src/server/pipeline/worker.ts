import * as repo from "../repositories/sqlite";
import { run } from "./runner";
import { watchCancellation } from "./worker-status";
const globalWorker = globalThis as typeof globalThis & {
  academicWorker?: {
    busy: boolean;
    initialized: Promise<void>;
    controllers: Map<string, AbortController>;
    timer?: ReturnType<typeof setInterval>;
  };
};
export function boot() {
  if (globalWorker.academicWorker) return globalWorker.academicWorker;
  const worker = {
    busy: false,
    initialized: repo.recoverInterrupted().then(() => repo.heartbeat()),
    controllers: new Map<string, AbortController>(),
    timer: undefined as ReturnType<typeof setInterval> | undefined,
  };
  globalWorker.academicWorker = worker;
  let heartbeatPending = false;
  worker.timer = setInterval(
    () => {
      if (!heartbeatPending) {
        heartbeatPending = true;
        void repo
          .heartbeat()
          .catch(() => console.error("[tm-worker] heartbeat failed"))
          .finally(() => {
            heartbeatPending = false;
          });
      }
      void tick().catch(() => console.error("[tm-worker] tick failed"));
    },
    process.env.DATABASE_URL?.startsWith("file:") ? 2000 : 5000,
  );
  worker.timer.unref();
  return worker;
}
export async function tick() {
  const w = boot();
  await w.initialized;
  if (w.busy) return;
  w.busy = true;
  try {
    const a = await repo.claim();
    if (!a) return;
    const controller = new AbortController();
    w.controllers.set(a.id, controller);
    const stopWatching = watchCancellation(a.id, controller);
    try {
      await run(a, controller.signal);
    } catch (e) {
      const current = await repo.get(a.id);
      if (current?.status === "running") {
        current.status = controller.signal.aborted ? "cancelled" : "failed";
        current.error =
          e instanceof Error ? e.message.slice(0, 1000) : "Analysis failed";
        await repo.save(current, "running");
      }
    } finally {
      stopWatching();
      w.controllers.delete(a.id);
    }
  } finally {
    w.busy = false;
  }
}
export async function cancel(id: string) {
  const a = await repo.get(id);
  if (!a) return false;
  if (a.status !== "queued" && a.status !== "running") return false;
  const changed = await repo.transition(id, a.status, "cancelled");
  if (changed) globalWorker.academicWorker?.controllers.get(id)?.abort();
  return changed;
}
