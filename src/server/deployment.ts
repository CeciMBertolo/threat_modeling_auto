/** Background work needs a persistent runner; never start a timer inside Vercel. */
export const analysisEnabled = () => process.env.ANALYSIS_ENABLED !== "false";
export const workerEnabled = () =>
  analysisEnabled() &&
  process.env.VERCEL !== "1" &&
  process.env.WORKER_ENABLED !== "false";
