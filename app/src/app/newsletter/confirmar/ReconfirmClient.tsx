"use client";

import { useState } from "react";

// Si se cambia el texto de esta página, cambiar RECONFIRM_TEXT_VERSION en
// src/app/api/newsletter/reconfirm/route.ts para que quede constancia de qué vio la persona.
export default function ReconfirmClient({ token }: { token?: string }) {
  const [status, setStatus] = useState<"ready" | "loading" | "done" | "gone" | "error">("ready");

  async function confirm() {
    if (!token) return;
    setStatus("loading");
    try {
      const response = await fetch("/api/newsletter/reconfirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.ok) setStatus("done");
      else if (response.status === 409) setStatus("gone");
      else setStatus("error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--negro)" }}>
      <section style={{ width: "min(100%, 480px)", padding: "40px 36px", background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 16, textAlign: "center" }}>
        <p style={{ color: "var(--oro)", fontSize: 12, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", marginBottom: 12 }}>Jorge Lorenzo Coach</p>
        {status === "done" ? (
          <>
            <h1 style={{ fontSize: 28, marginBottom: 12 }}>Listo, seguimos en contacto</h1>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.65 }}>Has confirmado que quieres seguir recibiendo la newsletter. Puedes darte de baja cuando quieras desde el enlace que verás al final de cada email.</p>
          </>
        ) : status === "gone" ? (
          <>
            <h1 style={{ fontSize: 28, marginBottom: 12 }}>Esta suscripción está dada de baja</h1>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.65 }}>Si quieres volver a recibir la newsletter, puedes apuntarte de nuevo desde la página de la newsletter.</p>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: 28, marginBottom: 12 }}>¿Quieres seguir recibiendo la newsletter?</h1>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.65, marginBottom: 28 }}>
              Estoy poniendo al día mi lista de contactos. Si quieres seguir recibiendo una idea a la semana sobre baloncesto y entrenamiento, confírmalo con un clic. Si no lo confirmas, dejaré de escribirte. Puedes darte de baja cuando quieras.
            </p>
            {!token ? (
              <p style={{ color: "#e07a7a" }}>Este enlace no es válido.</p>
            ) : (
              <button onClick={confirm} disabled={status === "loading"} style={{ width: "100%", border: "1px solid var(--oro)", background: "var(--oro)", color: "#111", borderRadius: 8, padding: "12px 16px", cursor: "pointer", font: "inherit", fontWeight: 700 }}>
                {status === "loading" ? "Procesando…" : "Sí, quiero seguir recibiéndola"}
              </button>
            )}
            {status === "error" && <p style={{ color: "#e07a7a", marginTop: 16, fontSize: 14 }}>No hemos podido procesar la confirmación. Inténtalo de nuevo.</p>}
            <p style={{ color: "var(--texto-suave)", fontSize: 12, marginTop: 24, lineHeight: 1.6 }}>
              Tratamos tu email para enviarte la newsletter. Más información en la <a href="/privacidad" style={{ color: "var(--oro)" }}>política de privacidad</a>.
            </p>
          </>
        )}
      </section>
    </main>
  );
}
