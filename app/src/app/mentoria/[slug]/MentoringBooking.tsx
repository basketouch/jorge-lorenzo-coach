"use client";

import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import { formatMadrid } from "@/lib/mentoria";
import { useEffect, useMemo, useState } from "react";

type Service = { slug: string; titulo: string; descripcion: string | null; duracion_minutos: number; acceso: "publico" | "alumnos"; precio_cents: number | null; stripe_price_id: string | null };
type Slot = { start: string; end: string; date: string };

export default function MentoringBooking({ service }: { service: Service }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { void fetch(`/api/mentorias/${service.slug}/slots`, { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: { slots: Slot[] }; error?: string }; if (!response.ok) throw new Error(result.error); setSlots(result.data?.slots ?? []); }).catch((error: Error) => setNotice(error.message || "No se han podido cargar los horarios.")).finally(() => setLoading(false)); }, [service.slug]);
  const dates = useMemo(() => [...new Set(slots.map((slot) => slot.date))], [slots]);
  const [date, setDate] = useState<string | null>(null);
  useEffect(() => { if (!date && dates[0]) setDate(dates[0]); }, [dates, date]);
  const visibleSlots = slots.filter((slot) => slot.date === date);
  const selectedSlot = slots.find((slot) => slot.start === selected) ?? null;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selected) { setNotice("Elige primero un horario."); return; }
    setSaving(true); setNotice(null);
    const paid = Boolean(service.precio_cents && service.stripe_price_id);
    const response = await fetch(`/api/mentorias/${service.slug}/${paid ? "pago" : "reservas"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre: name, email, inicio: selected, mensaje: message, consentimiento: consent }) });
    const result = await response.json() as { data?: { fecha_inicio: string }; url?: string; error?: string };
    setSaving(false);
    if (paid && response.ok && result.url) { window.location.assign(result.url); return; }
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido confirmar la reserva."); return; }
    setNotice(`Reserva confirmada para el ${formatMadrid(result.data.fecha_inicio, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. Te escribiré al email indicado con los detalles.`);
  };
  const isPaid = Boolean(service.precio_cents && service.stripe_price_id);
  const price = service.precio_cents ? new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(service.precio_cents / 100) : null;
  return <main style={page}><div style={shell}><header style={brand}><span>Jorge <b>Lorenzo</b></span><span style={tag}>MENTORÍA</span></header><section style={card}><div style={serviceHead}><p style={eyebrow}>{service.acceso === "alumnos" ? "Reserva para alumnos" : "Sesión individual"}</p><h1 style={title}>{service.titulo}</h1><p style={description}>{service.descripcion || "Elige el horario que mejor te encaje y reserva tu sesión."}</p><div style={duration}>{service.duracion_minutos} min · Hora de Madrid{price ? ` · ${price}` : " · Gratuita"}</div></div><div style={divider} /><form onSubmit={submit} style={body}><div><p style={eyebrow}>1. Elige un hueco</p>{loading ? <p style={muted}>Cargando los próximos horarios…</p> : dates.length === 0 ? <p style={muted}>No hay huecos disponibles ahora mismo. Vuelve a comprobarlo más tarde.</p> : <><div style={dateTabs}>{dates.slice(0, 9).map((day) => <button key={day} type="button" onClick={() => { setDate(day); setSelected(null); }} style={{ ...dateTab, borderColor: date === day ? "#d5b254" : "#3a3d43", background: date === day ? "#302919" : "#101114", color: date === day ? "#e1bd52" : "#c8c2b7" }}>{formatMadrid(`${day}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short" })}</button>)}</div><div style={slotGrid}>{visibleSlots.map((slot) => <button key={slot.start} type="button" onClick={() => setSelected(slot.start)} style={{ ...slotButton, borderColor: selected === slot.start ? "#d5b254" : "#383b40", background: selected === slot.start ? "#d5b254" : "#101114", color: selected === slot.start ? "#171717" : "#f0ece4" }}>{formatMadrid(slot.start, { hour: "2-digit", minute: "2-digit" })}</button>)}</div></>}</div><div style={divider} /><div><p style={eyebrow}>2. Tus datos</p><div style={formGrid}><label style={label}>NOMBRE<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} style={input} placeholder="Cómo quieres que te llame" /></label><label style={label}>EMAIL<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={input} placeholder="tu@email.com" /></label><label style={{ ...label, gridColumn: "1 / -1" }}>NOTA PARA JORGE (OPCIONAL)<textarea maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} style={{ ...input, minHeight: 72, resize: "vertical" }} placeholder="Qué te gustaría trabajar en la sesión…" /></label></div><label style={consentStyle}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />{MARKETING_CONSENT_TEXT}</label></div>{selectedSlot && <div style={summary}><span style={eyebrow}>Tu selección</span><strong>{formatMadrid(selectedSlot.start, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong></div>}{notice && <p role="status" style={{ color: notice.startsWith("Reserva confirmada") ? "#75dfa1" : "#ef9188", fontWeight: 700, lineHeight: 1.5 }}>{notice}</p>}<button disabled={saving || !selected || loading} style={{ ...confirm, opacity: saving || !selected || loading ? .55 : 1 }}>{saving ? (isPaid ? "Abriendo pago…" : "Confirmando…") : isPaid ? `Continuar al pago · ${price}` : "Confirmar reserva"}</button><p style={finePrint}>{isPaid ? "El hueco se mantiene 30 minutos mientras completas el pago seguro con Stripe." : "Al confirmar, Jorge recibe tu solicitud y tus datos se guardan para gestionar esta reserva. No necesitas crear una cuenta."}</p></form></section></div></main>;
}

const page: React.CSSProperties = { minHeight: "100vh", background: "radial-gradient(circle at 85% 0%, rgba(201,168,76,.12), transparent 26%), #0c0d0f", color: "#f4efe5", padding: "34px 18px 80px" };
const shell: React.CSSProperties = { maxWidth: 860, margin: "0 auto" };
const brand: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 3px 22px", color: "#fff", fontWeight: 800, letterSpacing: 1.3, textTransform: "uppercase", fontSize: 14 };
const tag: React.CSSProperties = { color: "#d5b254", fontSize: 10, letterSpacing: 1.4 };
const card: React.CSSProperties = { background: "#16171d", border: "1px solid rgba(213,178,84,.45)", borderRadius: 13, overflow: "hidden", boxShadow: "0 18px 55px rgba(0,0,0,.38)" };
const serviceHead: React.CSSProperties = { padding: "34px 38px 30px" };
const eyebrow: React.CSSProperties = { margin: 0, color: "#d5b254", fontSize: 11, fontWeight: 800, letterSpacing: 1.25, textTransform: "uppercase" };
const title: React.CSSProperties = { margin: "8px 0", fontSize: "clamp(30px, 5vw, 48px)", letterSpacing: "-.045em", lineHeight: 1.02 };
const description: React.CSSProperties = { maxWidth: 620, margin: 0, color: "#bbb7ae", lineHeight: 1.6, fontSize: 16 };
const duration: React.CSSProperties = { display: "inline-block", marginTop: 18, padding: "7px 10px", border: "1px solid rgba(213,178,84,.35)", borderRadius: 99, color: "#e1bd52", fontWeight: 800, fontSize: 12 };
const divider: React.CSSProperties = { height: 1, background: "rgba(255,255,255,.11)" };
const body: React.CSSProperties = { display: "grid", gap: 25, padding: "30px 38px 34px" };
const muted: React.CSSProperties = { margin: "10px 0 0", color: "#a7a39b", lineHeight: 1.55 };
const dateTabs: React.CSSProperties = { display: "flex", gap: 7, overflowX: "auto", padding: "13px 0 10px" };
const dateTab: React.CSSProperties = { flex: "0 0 auto", border: "1px solid", borderRadius: 6, padding: "9px 10px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer", textTransform: "capitalize" };
const slotGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(82px, 1fr))", gap: 8 };
const slotButton: React.CSSProperties = { border: "1px solid", borderRadius: 6, padding: "11px", font: "inherit", fontSize: 14, fontWeight: 800, cursor: "pointer" };
const formGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, marginTop: 13 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#a7a39b", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { boxSizing: "border-box", width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#f4efe5", padding: "12px", font: "inherit", fontSize: 15, outline: "none" };
const consentStyle: React.CSSProperties = { display: "flex", alignItems: "flex-start", gap: 9, color: "#aaa69e", fontSize: 12, lineHeight: 1.45, cursor: "pointer" };
const summary: React.CSSProperties = { display: "grid", gap: 4, padding: "15px", background: "#211f18", border: "1px solid rgba(213,178,84,.4)", borderRadius: 8 };
const confirm: React.CSSProperties = { width: "100%", border: "1px solid #d5b254", borderRadius: 7, background: "#d5b254", color: "#151515", padding: "14px", font: "inherit", fontSize: 15, fontWeight: 800, cursor: "pointer" };
const finePrint: React.CSSProperties = { margin: 0, color: "#88857f", fontSize: 11, lineHeight: 1.5, textAlign: "center" };
