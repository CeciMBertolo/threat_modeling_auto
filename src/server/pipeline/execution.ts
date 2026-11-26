import {
  analysisEnabled,
  workerEnabled,
  workflowEnabled,
  modelConfigured,
} from "../deployment";
import { workerStatus } from "../repositories/sqlite";
import { HttpError } from "../security/auth";

/** Refuse new work before changing the database when execution is not configured. */
export async function requireExecution() {
  if (!analysisEnabled())
    throw new HttpError(
      503,
      "Los análisis están en pausa hasta configurar el proveedor de IA. El archivo y las sesiones siguen disponibles.",
    );
  if (!modelConfigured())
    throw new HttpError(
      503,
      "Falta configurar el modelo y su API key privada.",
    );
  if (
    !workflowEnabled() &&
    !workerEnabled() &&
    !(await workerStatus()).available
  )
    throw new HttpError(
      503,
      "El ejecutor de análisis no está disponible. Reintentá más tarde.",
    );
}
