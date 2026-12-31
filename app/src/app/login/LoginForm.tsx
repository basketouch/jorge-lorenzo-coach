"use client";

import { useLeadCheck } from "@/components/LeadCheck";

import { useState } from "react";
import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { safeReturnPath } from "@/lib/safe-return-path";

export default function LoginForm({ activation = false }: { activation?: boolean } = {}) {
  const searchParams = useSearchParams();
  const redirect = activation ? "/cuenta" : safeReturnPath(searchParams.get("redirect"));
  const esDesdeSkool = redirect.includes("/drills/activar");

  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [aceptaMarketing, setAceptaMarketing] = useState(false);
  const [modo, setModo] = useState<"login" | "registro" | "recovery">(activation ? "recovery" : esDesdeSkool ? "registro" : "login");
  const [error, setError] = useState(searchParams.get("error") === "link_invalido" ? "El enlace ha caducado o no se ha abierto en el navegador en el que se solicitó. Solicita uno nuevo." : "");
  const [loading, setLoading] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [verPassword, setVerPassword] = useState(false);

  const supabase = createClient();

  const check = useLeadCheck("preview", modo === "registro");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (aceptaMarketing && check.pending) return;
    const fields = new FormData(e.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    setEmail(email);
    setError("");
    setLoading(true);

    if (modo === "recovery") {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/nueva-contrasena`,
      });
      if (error) { setError("No hemos podido enviar el email. Comprueba la dirección."); setLoading(false); return; }
      setEnviado(true);
      setLoading(false);
      return;
    }

    if (modo === "login") {
      const unavailable = "No se pudo verificar el acceso. Comprueba la conexión y vuelve a intentarlo.";
      const result = await supabase.auth.signInWithPassword({ email, password }).catch(() => null);
      if (!result || result.error) {
        const error = result?.error;
        setError(error?.code === "invalid_credentials" ? "Email o contraseña incorrectos. Si el navegador los ha rellenado, comprueba los datos guardados."
          : error?.status === 429 ? "Demasiados intentos. Espera unos minutos antes de volver a entrar."
          : unavailable);
        setLoading(false);
        return;
      }
      const { data } = result;

      if (!data.session?.access_token || !data.session.refresh_token) {
        setError("No hemos podido iniciar la sesión. Vuelve a intentarlo.");
        setLoading(false);
        return;
      }

      // Guardar la sesión en cookies antes de navegar: el middleware del servidor
      // debe reconocer al alumno al cargar la siguiente pantalla.
      const sessionResponse = await fetch("/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        }),
      }).catch(() => null);
      if (!sessionResponse?.ok) {
        setError("No hemos podido guardar la sesión. Vuelve a intentarlo.");
        setLoading(false);
        return;
      }

      window.location.assign(redirect);

    } else {
      if (!nombre.trim() || !apellido.trim()) {
        setError("El nombre y apellido son obligatorios.");
        setLoading(false);
        return;
      }
      const { data: registro, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { nombre: nombre.trim(), apellido: apellido.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/cuenta`,
        },
      });
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("already registered") || msg.includes("already exists") || msg.includes("user already") || msg.includes("database error")) {
          setError("Ya existe una cuenta con ese email. Inicia sesión o usa '¿Olvidaste tu contraseña?'");
        } else {
          setError(error.message);
        }
        setLoading(false);
        return;
      }

      // Con confirmación por email, Supabase no da error si el email ya tiene cuenta (por ejemplo, una
      // compra reciente) y tampoco envía nada: se reconoce porque el usuario viene sin identidades.
      if (registro.user && (registro.user.identities?.length ?? 0) === 0) {
        setError("Ya existe una cuenta con ese email. Si acabas de comprar, pulsa «¿Olvidaste tu contraseña?» para crear tu contraseña y entrar.");
        setLoading(false);
        return;
      }

      // Alta en el Hub solo si marcó la casilla de consentimiento de marketing
      fetch("/api/preview-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turnstileToken: check.token, email: email.trim(), nombre: nombre.trim(), apellido: apellido.trim(), origen: "registro", consentimiento: aceptaMarketing }),
      }).catch(() => {});

      setEnviado(true);
    }
    setLoading(false);
  }

  if (enviado) {
    return (
      <div style={{ textAlign: "center", padding: "48px 0" }}>
        <p style={{ fontSize: 32 }}>📧</p>
        <h2 style={{ marginTop: 16, marginBottom: 12 }}>Revisa tu email</h2>
        <p style={{ color: "var(--texto-suave)" }}>
          {modo === "recovery"
            ? <>Si existe una cuenta con ese correo, recibirás un enlace para establecer o restablecer tu contraseña en <strong style={{ color: "var(--texto)" }}>{email}</strong>.</>
            : <>Te hemos enviado un enlace de confirmación a <strong style={{ color: "var(--texto)" }}>{email}</strong>.</>
          }
        </p>
        {modo === "recovery" && <p style={{ color: "var(--texto-suave)", marginTop: 12, fontSize: 14 }}>Abre el enlace en este mismo navegador y dispositivo. Si no lo recibes, revisa spam o solicita otro.</p>}
        {modo === "recovery" && (
          <button
            type="button"
            onClick={() => { setModo("login"); setEnviado(false); setError(""); }}
            style={{ marginTop: 24, background: "none", border: "none", color: "var(--oro)", cursor: "pointer", fontSize: 14, fontWeight: 600 }}
          >
            Ya tengo contraseña · Iniciar sesión
          </button>
        )}
      </div>
    );
  }

  const opcionesAcceso = activation && (
    <div role="group" aria-label="Acceso al curso" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {(["recovery", "login"] as const).map(opcion => (
        <button key={opcion} type="button" aria-pressed={modo === opcion} disabled={loading}
          onClick={() => { if (modo !== opcion) { setModo(opcion); setError(""); } }}
          style={{
            flex: "1 1 124px", minHeight: 48, padding: "8px 10px", borderRadius: 6,
            fontSize: 14, lineHeight: 1.3, fontWeight: 600, cursor: "pointer",
            background: modo === opcion ? "rgba(201,168,76,.1)" : "transparent",
            color: modo === opcion ? "var(--oro)" : "var(--texto)",
            border: "1px solid " + (modo === opcion ? "var(--oro)" : "var(--borde)"),
          }}>
          {opcion === "recovery" ? "Es mi primera compra" : "Ya tengo contraseña"}
        </button>
      ))}
    </div>
  );

  // Pantalla de recuperación
  if (modo === "recovery") {
    return (
      <form method="post" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {opcionesAcceso}
        <p style={{ fontSize: 14, color: "var(--texto-suave)", marginBottom: 4 }}>
          {activation ? "Introduce el correo que usaste al pagar. Te enviaremos un enlace para crear o recuperar tu contraseña. Ábrelo en este navegador." : "Introduce tu email y solicita un enlace para restablecer tu contraseña."}
        </p>
        <input
          type="email" name="email" autoComplete="username" placeholder="Email" defaultValue={email}
          onChange={(e) => setEmail(e.target.value)}
          required style={inputStyle}
        />
        {error && <p style={{ color: "#e05c5c", fontSize: 14 }}>{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary"
          style={{ width: "100%", border: "none", cursor: "pointer" }}>
          {loading ? "..." : "Enviar enlace"}
        </button>
        {!activation && <button
          type="button"
          onClick={() => { setModo("login"); setError(""); }}
          style={{ background: "none", border: "none", color: "var(--texto-suave)", cursor: "pointer", fontSize: 14, textAlign: "center" }}
        >
          Ya tengo contraseña · Iniciar sesión
        </button>}
      </form>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {opcionesAcceso}
      {esDesdeSkool && (
        <div style={{
          background: "rgba(201,168,76,0.08)", border: "1px solid rgba(201,168,76,0.35)",
          borderRadius: 8, padding: "14px 16px", marginBottom: 4,
        }}>
          <p style={{ fontSize: 13, color: "var(--oro)", fontWeight: 700, marginBottom: 4 }}>
            Acceso Drill Lab · Skool
          </p>
          <p style={{ fontSize: 13, color: "var(--texto-suave)", lineHeight: 1.6 }}>
            Usa el mismo email y contraseña que tienes en Skool. Si es tu primera vez aquí, crea la cuenta con esos mismos datos.
          </p>
        </div>
      )}
      {modo === "registro" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <input
            type="text" placeholder="Nombre" value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required style={inputStyle}
          />
          <input
            type="text" placeholder="Apellido" value={apellido}
            onChange={(e) => setApellido(e.target.value)}
            required style={inputStyle}
          />
        </div>
      )}
      <input
        type="email" name="email" autoComplete="username" placeholder="Email" defaultValue={email}
        onChange={(e) => setEmail(e.target.value)}
        required style={inputStyle}
      />

      {/* Campo contraseña con ojo */}
      <div style={{ position: "relative" }}>
        <input
          type={verPassword ? "text" : "password"}
          key={modo} name="password" placeholder="Contraseña"
          autoComplete={modo === "login" ? "current-password" : "new-password"}
          required style={{ ...inputStyle, paddingRight: 44 }}
        />
        <button
          type="button"
          onClick={() => setVerPassword(!verPassword)}
          style={{
            position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
            background: "none", border: "none", cursor: "pointer",
            color: "var(--texto-suave)", fontSize: 18, lineHeight: 1, padding: 4,
          }}
          aria-label={verPassword ? "Ocultar contraseña" : "Ver contraseña"}
        >
          {verPassword ? "🙈" : "👁️"}
        </button>
      </div>

      {modo === "registro" && (
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12, lineHeight: 1.5, color: "var(--texto-suave)", cursor: "pointer", textAlign: "left" }}>
        <input type="checkbox" checked={aceptaMarketing} onChange={(e) => setAceptaMarketing(e.target.checked)} style={{ marginTop: 2, flexShrink: 0 }} />
        <span>{MARKETING_CONSENT_TEXT}</span>
      </label>
      )}

      {/* Olvidé mi contraseña — solo en modo login */}
      {modo === "login" && (
        <div style={{ textAlign: "right", marginTop: -8 }}>
          <button
            type="button"
            onClick={() => { setModo("recovery"); setError(""); }}
            style={{ background: "none", border: "none", color: "var(--texto-suave)", cursor: "pointer", fontSize: 13 }}
          >
            {activation ? "Crear o recuperar mi contraseña" : "¿Olvidaste tu contraseña?"}
          </button>
        </div>
      )}

      {error && <p style={{ color: "#e05c5c", fontSize: 14 }}>{error}</p>}

      {check.widget}
      {aceptaMarketing && check.pending && <small role="status">Verificando la suscripción. Puedes continuar sin ella desmarcando la casilla.</small>}
      <button type="submit" disabled={loading || (aceptaMarketing && check.pending)} className="btn-primary"
        style={{ width: "100%", border: "none", cursor: "pointer" }}>
        {loading ? "..." : modo === "login" ? "Entrar" : "Crear cuenta"}
      </button>

      {!activation && <p style={{ textAlign: "center", fontSize: 14, color: "var(--texto-suave)" }}>
        {modo === "login" ? "¿No tienes cuenta?" : "¿Ya tienes cuenta?"}{" "}
        <button type="button" onClick={() => { setModo(modo === "login" ? "registro" : "login"); setError(""); }}
          style={{ background: "none", border: "none", color: "var(--oro)", cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
          {modo === "login" ? "Regístrate" : "Inicia sesión"}
        </button>
      </p>}
    </form>
  );
}

const inputStyle: React.CSSProperties = {
  background: "var(--card)", border: "1px solid var(--borde)",
  borderRadius: 6, padding: "12px 16px",
  color: "var(--texto)", fontSize: 16, fontFamily: "inherit",
  outline: "none", width: "100%", boxSizing: "border-box",
};
