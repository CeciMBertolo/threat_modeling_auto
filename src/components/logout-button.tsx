"use client";
import { useState } from "react";
import { endSession } from "@/shared/end-session";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="session-control">
      <button
        type="button"
        className="logout-button"
        disabled={pending}
        aria-busy={pending}
        onClick={async () => {
          setPending(true);
          setError("");
          try {
            await endSession();
            window.location.replace("/login");
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "No se pudo cerrar la sesión.",
            );
            setPending(false);
          }
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v9m-5-7a8 8 0 1 0 10 0" />
        </svg>
        {pending ? "Cerrando sesión…" : "Cerrar sesión"}
      </button>
      {error && (
        <p className="session-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
