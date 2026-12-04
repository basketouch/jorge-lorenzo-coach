"use client";

import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import { formatMadrid } from "@/lib/mentoria";
import { useEffect, useMemo, useState } from "react";
import styles from "./MentoringBooking.module.css";

type Service = { slug: string; titulo: string; descripcion: string | null; duracion_minutos: number; acceso: "publico" | "alumnos"; precio_cents: number | null; stripe_price_id: string | null; imagen_url: string | null; imagen_alt: string | null };
type Slot = { start: string; end: string; date: string };

function calendarDaysFor(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const leadingEmptyDays = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return Array.from({ length: leadingEmptyDays + daysInMonth }, (_, index) => {
    if (index < leadingEmptyDays) return null;
    const day = index - leadingEmptyDays + 1;
    return { day, date: `${monthKey}-${String(day).padStart(2, "0")}` };
  });
}

function calendarMonthLabel(monthKey: string) {
  return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthKey}-01T12:00:00Z`));
}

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
  useEffect(() => {
    const photo = document.querySelector<HTMLElement>(`.${styles.photo}`);
    if (!photo) return;
    if (!service.imagen_url) { photo.style.display = "none"; return; }
    photo.style.backgroundImage = `linear-gradient(180deg, rgba(12,13,15,.05) 20%, rgba(22,23,29,.96) 100%), url("${service.imagen_url}")`;
    photo.setAttribute("aria-label", service.imagen_alt || service.titulo);
    return () => { photo.style.backgroundImage = ""; photo.style.display = ""; };
  }, [service.imagen_alt, service.imagen_url, service.titulo]);
  useEffect(() => { void fetch(`/api/mentorias/${service.slug}/slots`, { cache: "no-store" }).then(async (response) => { const result = await response.json() as { data?: { slots: Slot[] }; error?: string }; if (!response.ok) throw new Error(result.error); setSlots(result.data?.slots ?? []); }).catch((error: Error) => setNotice(error.message || "No se han podido cargar los horarios.")).finally(() => setLoading(false)); }, [service.slug]);
  const dates = useMemo(() => [...new Set(slots.map((slot) => slot.date))], [slots]);
  const [chosenDate, setDate] = useState<string | null>(null);
  const calendarMonths = useMemo(() => [...new Set(dates.map((item) => item.slice(0, 7)))], [dates]);
  const [calendarMonth, setCalendarMonth] = useState<string | null>(null);
  const date = chosenDate && dates.includes(chosenDate) ? chosenDate : dates[0] ?? null;
  const visibleSlots = slots.filter((slot) => slot.date === date);
  const slotStride = Math.max(1, Math.round(service.duracion_minutos / 30));
  const displayedSlots = visibleSlots.filter((_, index) => index % slotStride === 0);
  const selectedSlot = slots.find((slot) => slot.start === selected) ?? null;
  const availableDates = useMemo(() => new Set(dates), [dates]);
  const currentCalendarMonth = calendarMonth && calendarMonths.includes(calendarMonth) ? calendarMonth : calendarMonths[0] ?? null;
  const currentCalendarMonthIndex = currentCalendarMonth ? calendarMonths.indexOf(currentCalendarMonth) : -1;
  const calendarDays = useMemo(() => currentCalendarMonth ? calendarDaysFor(currentCalendarMonth) : [], [currentCalendarMonth]);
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
  return <main style={page}><div style={shell}><header style={brand}><span>Jorge <b>Lorenzo</b></span><span style={tag}>Reserva de mentoría</span></header><section className={styles.card}><aside className={styles.rail}><div className={styles.photo} role="img" aria-label="Jorge Lorenzo con el trofeo de campeón del mundo de baloncesto"><span>Campeón del Mundo · China 2019</span></div><div className={styles.railIntro}><p style={eyebrow}>{service.acceso === "alumnos" ? "Reserva para alumnos" : "Sesión individual"}</p><h1 style={title}>{service.titulo}</h1><p style={description}>{service.descripcion || "Elige el horario que mejor te encaje y reserva tu sesión."}</p><div style={duration}>{service.duracion_minutos} min <span>·</span> Madrid <span>·</span> {price || "Gratuita"}</div></div><div className={styles.selection}><p style={eyebrow}>Tu sesión</p>{selectedSlot ? <><strong>{formatMadrid(selectedSlot.start, { weekday: "long", day: "numeric", month: "long" })}</strong><b>{formatMadrid(selectedSlot.start, { hour: "2-digit", minute: "2-digit" })} h</b></> : <p>Selecciona día y hora para continuar.</p>}</div></aside><form onSubmit={submit} className={styles.booking}><section><div className={styles.sectionTop}><div><p style={eyebrow}>01 · Elige un hueco</p><h2 className={styles.stepTitle}>Tu horario</h2></div><span className={styles.timezone}>Hora de Madrid</span></div>{loading ? <p style={muted}>Cargando los próximos horarios…</p> : dates.length === 0 ? <p style={muted}>No hay huecos disponibles ahora mismo. Vuelve a comprobarlo más tarde.</p> : <><div className={styles.calendar}><div className={styles.calendarHeader}><button type="button" className={styles.calendarNav} aria-label="Mes anterior" disabled={currentCalendarMonthIndex <= 0} onClick={() => setCalendarMonth(calendarMonths[currentCalendarMonthIndex - 1])}>←</button><strong>{currentCalendarMonth ? calendarMonthLabel(currentCalendarMonth) : ""}</strong><button type="button" className={styles.calendarNav} aria-label="Mes siguiente" disabled={currentCalendarMonthIndex === -1 || currentCalendarMonthIndex >= calendarMonths.length - 1} onClick={() => setCalendarMonth(calendarMonths[currentCalendarMonthIndex + 1])}>→</button></div><div className={styles.calendarWeekdays}>{["L", "M", "X", "J", "V", "S", "D"].map((day) => <span key={day}>{day}</span>)}</div><div className={styles.calendarGrid}>{calendarDays.map((item, index) => item ? <button key={item.date} type="button" disabled={!availableDates.has(item.date)} onClick={() => { setDate(item.date); setSelected(null); }} className={date === item.date ? styles.calendarDayActive : availableDates.has(item.date) ? styles.calendarDay : styles.calendarDayUnavailable}>{item.day}</button> : <span key={`empty-${index}`} aria-hidden="true" />)}</div></div><div className={styles.timeSlots}><p>Horarios disponibles {date ? `· ${formatMadrid(`${date}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" })}` : ""}</p><div className={styles.slotGrid}>{displayedSlots.map((slot) => <button key={slot.start} type="button" onClick={() => setSelected(slot.start)} className={selected === slot.start ? styles.slotActive : styles.slot}>{formatMadrid(slot.start, { hour: "2-digit", minute: "2-digit" })}</button>)}</div></div></>}</section><div className={styles.rule} /><section><p style={eyebrow}>02 · Tus datos</p><h2 className={styles.stepTitle}>Para confirmar</h2><div className={styles.formGrid}><label style={label}>NOMBRE<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} style={input} placeholder="Cómo quieres que te llame" /></label><label style={label}>EMAIL<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} style={input} placeholder="tu@email.com" /></label><label className={styles.noteLabel} style={label}>NOTA PARA JORGE <span style={{ color: "#78756e", fontWeight: 600 }}>(opcional)</span><textarea maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} style={{ ...input, minHeight: 66, resize: "vertical" }} placeholder="Qué te gustaría trabajar en la sesión…" /></label></div><label style={consentStyle}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span style={consentText}>{MARKETING_CONSENT_TEXT}</span></label></section>{notice && <p role="status" style={{ color: notice.startsWith("Reserva confirmada") ? "#75dfa1" : "#ef9188", fontWeight: 700, lineHeight: 1.5 }}>{notice}</p>}<button disabled={saving || !selected || loading} style={{ ...confirm, opacity: saving || !selected || loading ? .55 : 1 }}>{saving ? (isPaid ? "Abriendo pago…" : "Confirmando…") : isPaid ? `Continuar al pago · ${price}` : "Confirmar reserva"}</button><p style={finePrint}>{isPaid ? "Pago seguro con Stripe. El horario queda retenido 30 minutos mientras completas el pago." : "No necesitas crear una cuenta. Tus datos se usan solo para gestionar esta sesión."}</p></form></section></div></main>;
}

const page: React.CSSProperties = { minHeight: "100vh", background: "radial-gradient(circle at 100% 0%, rgba(201,168,76,.11), transparent 32%), #0c0d0f", color: "#f4efe5", padding: "24px 18px 72px" };
const shell: React.CSSProperties = { maxWidth: 1180, margin: "0 auto" };
const brand: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px 18px", color: "#fff", fontWeight: 800, letterSpacing: 1.3, textTransform: "uppercase", fontSize: 13 };
const tag: React.CSSProperties = { color: "#d5b254", fontSize: 10, letterSpacing: 1.4 };
const eyebrow: React.CSSProperties = { margin: 0, color: "#d5b254", fontSize: 11, fontWeight: 800, letterSpacing: 1.25, textTransform: "uppercase" };
const title: React.CSSProperties = { margin: "9px 0 13px", fontSize: "clamp(32px, 3.5vw, 54px)", letterSpacing: "-.052em", lineHeight: .98 };
const description: React.CSSProperties = { margin: 0, color: "#bbb7ae", lineHeight: 1.55, fontSize: 15 };
const duration: React.CSSProperties = { display: "inline-flex", gap: 7, alignItems: "center", marginTop: 22, padding: "8px 10px", border: "1px solid rgba(213,178,84,.35)", borderRadius: 6, color: "#e1bd52", fontWeight: 800, fontSize: 12 };
const muted: React.CSSProperties = { margin: "10px 0 0", color: "#a7a39b", lineHeight: 1.55 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#a7a39b", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { boxSizing: "border-box", width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#f4efe5", padding: "12px", font: "inherit", fontSize: 15, outline: "none" };
const consentStyle: React.CSSProperties = { display: "flex", alignItems: "flex-start", gap: 9, color: "#aaa69e", fontSize: 12, lineHeight: 1.45, cursor: "pointer" };
const consentText: React.CSSProperties = { minWidth: 0 };
const confirm: React.CSSProperties = { width: "100%", border: "1px solid #d5b254", borderRadius: 7, background: "#d5b254", color: "#151515", padding: "14px", font: "inherit", fontSize: 15, fontWeight: 800, cursor: "pointer" };
const finePrint: React.CSSProperties = { margin: 0, color: "#88857f", fontSize: 11, lineHeight: 1.5, textAlign: "center" };
