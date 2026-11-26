import { workerEnabled } from "./server/deployment";
export async function register() {
  if (
    workerEnabled() &&
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { boot } = await import("./server/pipeline/worker");
    await boot().initialized;
  }
}
