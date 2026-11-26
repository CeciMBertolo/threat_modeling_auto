"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="backend-unavailable">
      <span className="eyebrow accent">THREAT MODELING AUTO</span>
      <h1>La sala está en pausa.</h1>
      <p>
        No pudimos recuperar el expediente en este momento. Volvé a intentarlo
        antes de iniciar otra operación.
      </p>
      <button onClick={reset}>Volver a intentar</button>
      <p className="helper">Construido por Cecilia Bertolo.</p>
    </main>
  );
}
