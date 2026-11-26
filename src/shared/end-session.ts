/** Navigate away only after the server confirms that the session was revoked. */
export async function endSession(
  url = "/api/auth/logout",
  timeoutMs = 10_000,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new Error(
      "No pudimos contactar al servidor para cerrar la sesión. Volvé a intentarlo.",
    );
  }
  const result: unknown = await response.json().catch(() => null);
  if (
    !response.ok ||
    typeof result !== "object" ||
    result === null ||
    !("ok" in result) ||
    result.ok !== true
  )
    throw new Error(
      "El servidor no confirmó el cierre de sesión. Volvé a intentarlo.",
    );
}
