import { analysisStatus } from "../repositories/sqlite";
import { executionState } from "../repositories/execution-leases";
/** A cancel request can arrive at a Vercel instance, separate from the model process. */
export function watchCancellation(
  id: string,
  controller: AbortController,
  intervalMs = 3000,
  executionToken?: string,
) {
  let pending = false,
    stopped = false;
  const timer = setInterval(() => {
    if (pending || stopped) return;
    pending = true;
    void (
      executionToken
        ? executionState(id)
        : analysisStatus(id).then((status) => ({ status, token: null }))
    )
      .then((state) => {
        if (
          !stopped &&
          (state?.status !== "running" ||
            (executionToken && state.token !== executionToken))
        )
          controller.abort(new Error("Analysis cancelled remotely"));
      })
      .catch(() => console.error("[tm-worker] cancellation check failed"))
      .finally(() => {
        pending = false;
      });
  }, intervalMs);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
