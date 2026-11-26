import type { Analysis } from "./schemas";
export class ClientError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
/** One request at a time. Transient transport/server failures must not freeze progress. */
export function watchAnalysis(options: {
  read: () => Promise<Analysis>;
  onValue: (a: Analysis) => void;
  onError: (e: unknown, retrying: boolean) => void;
  intervalMs?: number;
  retryMs?: number;
}) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function poll() {
    try {
      const a = await options.read();
      if (stopped) return;
      options.onValue(a);
      if (["queued", "running"].includes(a.status))
        timer = setTimeout(() => void poll(), options.intervalMs ?? 2000);
    } catch (e) {
      if (stopped) return;
      const retrying = !(e instanceof ClientError && e.status < 500);
      options.onError(e, retrying);
      if (retrying)
        timer = setTimeout(() => void poll(), options.retryMs ?? 5000);
    }
  }
  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
