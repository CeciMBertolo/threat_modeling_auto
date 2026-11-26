import { workflowEnabled } from "../deployment";
import {
  assignExecution,
  interruptAssigned,
} from "../repositories/execution-leases";
import { analysisWorkflow } from "../../workflows/analysis";
export async function dispatch(id: string) {
  if (!workflowEnabled()) return;
  const token = await assignExecution(id);
  try {
    const { start } = await import("workflow/api");
    await start(analysisWorkflow, [id, token]);
  } catch {
    await interruptAssigned(
      id,
      token,
      "No se pudo iniciar el ejecutor. Reintentá con Reanudar.",
    );
  }
}
