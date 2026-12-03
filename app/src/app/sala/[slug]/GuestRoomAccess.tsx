"use client";

import { useState } from "react";
import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";

type Room = {
  slug: string;
  titulo: string;
  descripcion: string | null;
  fecha_inicio: string | null;
  duracion_minutos: number | null;
  acceso_previo_minutos: number;
  estado: "programada" | "abierta" | "finalizada" | "cancelada";
};

function scheduleLabel(room: Room) {
  if (!room.fecha_inicio) return "Disponible ahora";
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  }).format(new Date(room.fecha_inicio));
}

export default function GuestRoomAccess({ room }: { room: Room }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const closed = room.estado === "finalizada" || room.estado === "cancelada";

  const enter = async (event: React.FormEvent) => {
    event.preventDefault();
    if (closed) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/salas/${room.slug}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: name, email, password, consentimiento: marketingConsent }),
      });
      const result = await response.json() as { error?: string; redirect?: string };
      if (!response.ok || !result.redirect) throw new Error(result.error || "No se ha podido abrir la sala.");
      window.location.assign(result.redirect);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se ha podido abrir la sala.");
      setLoading(false);
    }
  };

  return <main style={page}>
    <header style={header}><a href="/" style={brand}>JORGE <span style={{ color: "#d5b254" }}>LORENZO</span></a><span style={headerLabel}>SALA POR ENLACE</span></header>
    <section style={shell}>
      <div style={topline}><span style={eyebrow}>PASE DE SALA</span><span style={{ ...status, color: closed ? "#df8a82" : room.fecha_inicio ? "#e1bd52" : "#65df9b" }}>● {closed ? "SALA CERRADA" : room.fecha_inicio ? "PRÓXIMA SESIÓN" : "ABIERTA AHORA"}</span></div>
      <div style={body}>
        <p style={meta}>{scheduleLabel(room)}{room.duracion_minutos ? ` · ${room.duracion_minutos} min` : ""}</p>
        <h1 style={title}>{room.titulo}</h1>
        {room.descripcion && <p style={description}>{room.descripcion}</p>}

        <div style={infoStrip}>
          <div style={initial}>J</div>
          <div><strong style={{ color: "#f7f3ea", display: "block", fontSize: 14 }}>Imparte Jorge Lorenzo</strong><span style={{ color: "#b9b4aa", fontSize: 13 }}>{room.fecha_inicio ? `Podrás entrar ${room.acceso_previo_minutos ? `${room.acceso_previo_minutos} min antes de empezar` : "a la hora indicada"}.` : "Acceso directo con el enlace y la contraseña."}</span></div>
        </div>

        {closed ? <div style={closedBox}>Esta sala ya no admite más entradas.</div> : <form onSubmit={enter} style={form}>
          <p style={formIntro}>El acceso es gratuito y no necesitas una cuenta. Déjanos tu email, el nombre con el que quieres aparecer y la contraseña que te ha enviado Jorge.</p>
          <label style={label}>TU NOMBRE<input required minLength={2} maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="Cómo te llamas" autoComplete="name" style={input} /></label>
          <label style={label}>TU EMAIL<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="tu@email.com" autoComplete="email" style={input} /></label>
          <label style={label}>CONTRASEÑA DE LA SALA<input required minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Contraseña" type="password" autoComplete="current-password" style={input} /></label>
          <label style={consentLabel}><input type="checkbox" checked={marketingConsent} onChange={(event) => setMarketingConsent(event.target.checked)} style={{ marginTop: 2, flexShrink: 0 }} /><span>{MARKETING_CONSENT_TEXT}</span></label>
          {error && <p role="alert" style={errorStyle}>{error}</p>}
          <button type="submit" disabled={loading} style={{ ...enterButton, opacity: loading ? .7 : 1 }}>{loading ? "Abriendo sala…" : "Entrar a la sala"}</button>
        </form>}
      </div>
    </section>
    <p style={footer}>Acceso privado con enlace y contraseña</p>
  </main>;
}

const page: React.CSSProperties = { minHeight: "100dvh", background: "radial-gradient(ellipse at 82% 14%, rgba(201,168,76,.12), transparent 42%), #0d0d0e", color: "#f7f3ea", fontFamily: "Arial, sans-serif", padding: "0 20px 40px" };
const header: React.CSSProperties = { height: 68, maxWidth: 1060, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255,255,255,.12)" };
const brand: React.CSSProperties = { color: "#f7f3ea", textDecoration: "none", letterSpacing: 1.25, fontWeight: 800, fontSize: 15 };
const headerLabel: React.CSSProperties = { color: "#8f8a82", letterSpacing: 1.2, fontSize: 11, fontWeight: 800 };
const shell: React.CSSProperties = { maxWidth: 760, margin: "clamp(48px, 10vh, 112px) auto 0", border: "1px solid rgba(213,178,84,.48)", borderRadius: 14, background: "#17171b", overflow: "hidden", boxShadow: "0 26px 65px rgba(0,0,0,.38)" };
const topline: React.CSSProperties = { padding: "18px 28px", display: "flex", justifyContent: "space-between", gap: 14, borderBottom: "1px solid rgba(255,255,255,.1)", background: "#1c1b1a" };
const eyebrow: React.CSSProperties = { color: "#d5b254", fontWeight: 800, fontSize: 11, letterSpacing: 1.25 };
const status: React.CSSProperties = { fontWeight: 800, fontSize: 11, letterSpacing: 1.1, whiteSpace: "nowrap" };
const body: React.CSSProperties = { padding: "clamp(28px, 6vw, 54px)" };
const meta: React.CSSProperties = { margin: 0, color: "#b9b4aa", fontSize: 14, textTransform: "capitalize" };
const title: React.CSSProperties = { margin: "14px 0 0", fontSize: "clamp(31px, 6vw, 51px)", lineHeight: 1.06, letterSpacing: "-.035em", color: "#fff" };
const description: React.CSSProperties = { margin: "18px 0 0", color: "#b9b4aa", fontSize: 16, lineHeight: 1.55, maxWidth: 560 };
const infoStrip: React.CSSProperties = { display: "flex", gap: 13, alignItems: "center", marginTop: 32, padding: "14px 16px", border: "1px solid rgba(213,178,84,.35)", borderRadius: 9, background: "#211f17" };
const initial: React.CSSProperties = { minWidth: 38, height: 38, borderRadius: "50%", display: "grid", placeItems: "center", color: "#e1bd52", background: "#4a3a12", fontWeight: 800 };
const form: React.CSSProperties = { display: "grid", gap: 15, marginTop: 32, paddingTop: 28, borderTop: "1px solid rgba(255,255,255,.1)" };
const formIntro: React.CSSProperties = { color: "#b9b4aa", fontSize: 14, lineHeight: 1.55, marginBottom: 3 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#a7a39b", fontSize: 10, letterSpacing: 1.05, fontWeight: 800 };
const input: React.CSSProperties = { border: "1px solid #414039", borderRadius: 7, background: "#0f1011", color: "#fff", padding: "13px 14px", font: "inherit", fontSize: 15, outline: "none" };
const enterButton: React.CSSProperties = { marginTop: 4, border: "1px solid #e1bd52", borderRadius: 7, background: "#d5b254", color: "#171717", padding: "14px 18px", font: "inherit", fontSize: 14, fontWeight: 800, cursor: "pointer" };
const errorStyle: React.CSSProperties = { margin: 0, color: "#e8877d", fontSize: 13, fontWeight: 700 };
const consentLabel: React.CSSProperties = { display: "flex", gap: 10, alignItems: "flex-start", color: "#a7a39b", fontSize: 12, lineHeight: 1.5, cursor: "pointer" };
const closedBox: React.CSSProperties = { marginTop: 30, padding: "16px", border: "1px solid rgba(223,138,130,.42)", borderRadius: 8, color: "#e8a19b", background: "rgba(159,55,50,.1)", fontWeight: 700, fontSize: 14 };
const footer: React.CSSProperties = { textAlign: "center", margin: "34px 0 0", color: "#77736d", fontSize: 12 };
