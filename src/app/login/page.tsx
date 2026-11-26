"use client";
import { useState, type FormEvent } from "react";
import { TraceMap } from "@/components/trace-map";
export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: form.get("username"),
          password: form.get("password"),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          data?.error || "El servidor no está disponible. Volvé a intentarlo.",
        );
      window.location.assign("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <section className="login-story" aria-label="Threat Modeling Auto">
        <div className="login-masthead">
          <span className="film-logo">[t/m]</span>
          <span>
            THREAT MODELING AUTO
            <br />
            <small>EDICIÓN ACADÉMICA</small>
          </span>
        </div>
        <div className="login-story-copy">
          <span className="eyebrow">LA SALA DE ANÁLISIS</span>
          <h1>
            El ataque empieza
            <br />
            <em>en una suposición.</em>
          </h1>
          <p>
            Seguí el rastro. Cuestioná los controles.
            <br />
            No cierres el caso sin mirar la evidencia.
          </p>
        </div>
        <TraceMap compact />
        <div className="login-credit">Construido por Cecilia Bertolo.</div>
      </section>
      <section className="login-access" aria-labelledby="access-title">
        <div className="access-topline">
          <span>ACCESO AL LABORATORIO</span>
          <span>TM / AUTO</span>
        </div>
        <div className="login-card">
          <span className="eyebrow accent">TU PUESTO EN LA MESA</span>
          <h2 id="access-title">Entrar a la sala.</h2>
          <p>
            Arquitectura, amenazas y un debate entre agentes. La última revisión
            es tuya.
          </p>
          <form onSubmit={submit}>
            <label>
              Usuario
              <input
                name="username"
                type="text"
                autoComplete="username"
                required
                placeholder="Tu usuario"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Tu contraseña"
                required
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button disabled={busy}>
              {busy ? "Ingresando…" : "Entrar al laboratorio"}
            </button>
          </form>
          <p className="access-note">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5zM12 15v3" />
            </svg>
            Acceso de demostración · un espacio de trabajo compartido
          </p>
        </div>
        <footer className="access-footer">
          <span>STRIDE · RED / BLUE · SÍNTESIS</span>
          <span>INVESTIGAR PARA DEFENDER.</span>
        </footer>
      </section>
    </main>
  );
}
