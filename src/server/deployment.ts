/** Background work needs a persistent runner; never start a timer inside Vercel. */
export const analysisEnabled = () => process.env.ANALYSIS_ENABLED !== "false";
export const workflowEnabled = () => process.env.EXECUTION_MODE === "workflow";
export const modelConfigured = () => {
  const provider = process.env.LLM_PROVIDER || "ollama";
  if (provider === "groq")
    return Boolean(
      process.env.GROQ_API_KEY?.trim() && process.env.LLM_MODEL?.trim(),
    );
  if (provider === "openai")
    return Boolean(
      process.env.OPENAI_API_KEY?.trim() && process.env.LLM_MODEL?.trim(),
    );
  return provider === "ollama" && !workflowEnabled();
};
export const workerEnabled = () =>
  analysisEnabled() &&
  !workflowEnabled() &&
  process.env.VERCEL !== "1" &&
  process.env.WORKER_ENABLED !== "false";
