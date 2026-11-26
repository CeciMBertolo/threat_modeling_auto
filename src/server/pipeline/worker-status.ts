import { analysisStatus } from "../repositories/sqlite";
/** A cancel request can arrive at a Vercel instance, separate from the model process. */
export function watchCancellation(
  id: string,
  controller: AbortController,
  intervalMs = 3000,
) {
  let pending = false,
    stopped = false;
  const timer = setInterval(() => {
    if (pending || stopped) return;
    pending = true;
    void analysisStatus(id)
      .then((status) => {
        if (!stopped && status !== "running")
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
