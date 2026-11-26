import { sleep } from "workflow";
import { executeAssigned } from "../server/pipeline/durable-executor";
import { interruptAssigned } from "../server/repositories/execution-leases";

export async function analysisWorkflow(id: string, token: string) {
  "use workflow";
  try {
    for (let attempt = 0; attempt < 120; attempt++) {
      const result = await executeStep(id, token);
      if (!["busy", "continue"].includes(result.kind)) return;
      await sleep(result.delayMs);
    }
  } catch {
    await interruptStep(id, token);
    return;
  }
  await interruptStep(id, token);
}
async function executeStep(id: string, token: string) {
  "use step";
  return executeAssigned(id, token);
}
// Model calls already have a bounded retry and token budget inside the pipeline.
executeStep.maxRetries = 0;
async function interruptStep(id: string, token: string) {
  "use step";
  await interruptAssigned(id, token);
}
