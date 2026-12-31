"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase-browser";

/**
 * Mensaje para cada fallo de updateUser. Antes todos mostraban «el enlace puede haber expirado»,
 * y eso engañaba: una contraseña igual a la anterior (same_password) no es un enlace caducado.
 */
function mensajeDeError(error: { code?: string; name?: string; message?: string }): string {
  switch (error.code) {
    case "same_password":
      return "La nueva contraseña debe ser distinta de la anterior.";
    case "weak_password":
      return "La contraseña es demasiado débil. Prueba con una más larga y mezcla letras y números.";
    case "over_request_rate_limit":
      return "Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.";
    case "session_not_found":
    case "session_expired":
    case "otp_expired":
      return "El enlace ha caducado o ya se ha usado. Solicita uno nuevo.";
  }
  // Sin sesión de recuperación (enlace abierto en otro navegador, ya usado o caducado).
  if (error.name === "AuthSessionMissingError" || /auth session missing/i.test(error.message ?? "")) {
    return "El enlace ha caducado o ya se ha usado. Solicita uno nuevo.";
  }
  return "No se pudo actualizar la contraseña. Inténtalo de nuevo y, si sigue fallando, solicita un enlace nuevo.";
}

export default function NuevaContrasenaForm() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const password = String(fields.get("password") ?? "");
    const confirm = String(fields.get("confirm") ?? "");
    setError("");

    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      setError(mensajeDeError(error));
      return;
    }

    setOk(true);

  }

  if (ok) {
    return (
      <div style={{ textAlign: "center", padding: "48px 0" }}>
        <p style={{ fontSize: 40 }}>✅</p>
        <h2 style={{ marginTop: 16, marginBottom: 8 }}>Contraseña actualizada</h2>
        <p style={{ color: "var(--texto-suave)", marginBottom: 24 }}>Ya puedes entrar con tu nueva contraseña.</p>
        <Link className="btn-primary" href="/login">Iniciar sesión</Link>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <p style={{ fontSize: 14, color: "var(--texto-suave)" }}>
        Elige una nueva contraseña para tu cuenta.
      </p>
      <input
        type="password"
        placeholder="Nueva contraseña"
        name="password" autoComplete="new-password"
        required
        minLength={6}
        style={inputStyle}
      />
      <input
        type="password"
        placeholder="Repetir contraseña"
        name="confirm" autoComplete="new-password"
        required
        style={inputStyle}
      />
      {error && <p style={{ color: "#e05c5c", fontSize: 14 }}>{error} <Link href="/activar-acceso" style={{ color: "var(--oro)" }}>Solicitar otro enlace</Link></p>}
      <button
        type="submit"
        disabled={loading}
        className="btn-primary"
        style={{ border: "none", cursor: "pointer" }}
      >
        {loading ? "..." : "Guardar contraseña"}
      </button>
    </form>
  );
}

const inputStyle: React.CSSProperties = {
  background: "var(--card)", border: "1px solid var(--borde)",
  borderRadius: 6, padding: "12px 16px",
  color: "var(--texto)", fontSize: 16, fontFamily: "inherit",
  outline: "none", width: "100%", boxSizing: "border-box",
};
