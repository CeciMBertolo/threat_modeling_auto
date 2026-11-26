"use client";
import { useState, type FormEvent } from "react";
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
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.assign("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo iniciar sesión.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <a href="https://blabsuy.com" className="wordmark">
        BLABS<span> / RESEARCH</span>
      </a>
      <div className="login-card">
        <span className="eyebrow">AGENTIC TM · ACADEMIC EDITION</span>
        <h1>
          El riesgo se entiende.
          <br />
          <em>Después se discute.</em>
        </h1>
        <p>
          Arquitectura, evidencia y una conversación entre agentes. La decisión
          final es humana.
        </p>
        <form onSubmit={submit}>
          <label>
            Correo
            <input
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="tu@correo.com"
            />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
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
        <small>Acceso de demostración · un único espacio de trabajo</small>
      </div>
      <footer>
        THREAT MODELING AUTO <span>STRIDE / RED / BLUE / SYNTHESIS</span>
      </footer>
    </main>
  );
}
