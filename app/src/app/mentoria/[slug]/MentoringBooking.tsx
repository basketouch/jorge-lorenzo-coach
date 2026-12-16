"use client";

import { formatMadrid } from "@/lib/mentoria";
import { INSIDE_LIFE_CONSENT_TEXT } from "@/lib/marketing-consent";
import { useEffect, useMemo, useState } from "react";
import styles from "./MentoringBooking.module.css";

type Service = { slug: string; titulo: string; descripcion: string | null; duracion_minutos: number; acceso: "publico" | "alumnos"; precio_cents: number | null; stripe_price_id: string | null; imagen_url: string | null; imagen_alt: string | null; temas_titulo: string | null; temas: string[] | null; temas_cierre: string | null };
type Slot = { start: string; end: string; date: string };

const weekdayLabels = ["L", "M", "X", "J", "V", "S", "D"];

function monthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}`;
}

function addMonths(month: string, amount: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + amount, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function daysForMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return Array.from({ length: leadingDays + daysInMonth }, (_, index) => {
    if (index < leadingDays) return null;
    const day = index - leadingDays + 1;
    return `${year}-${String(monthNumber).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });
}

export default function MentoringBooking({ service, usuario }: { service: Service; usuario: { email: string; nombre: string } | null }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState(usuario?.nombre ?? "");
  const [email, setEmail] = useState(usuario?.email ?? "");
  const [message, setMessage] = useState("");
  const [insideLife, setInsideLife] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(monthKey);
  const [chosenDate, setDate] = useState<string | null>(null);
  const firstBookableMonth = useMemo(() => monthKey(), []);
  useEffect(() => {
    const photo = document.querySelector<HTMLElement>(`.${styles.photo}`);
    if (!photo) return;
    if (!service.imagen_url) { photo.style.display = "none"; return; }
    photo.style.backgroundImage = `linear-gradient(180deg, rgba(12,13,15,.05) 20%, rgba(22,23,29,.96) 100%), url("${service.imagen_url}")`;
    photo.setAttribute("aria-label", service.imagen_alt || service.titulo);
    return () => { photo.style.backgroundImage = ""; photo.style.display = ""; };
  }, [service.imagen_alt, service.imagen_url, service.titulo]);
  useEffect(() => {
    let active = true;
    void fetch(`/api/mentorias/${service.slug}/slots?from=${visibleMonth}-01&days=31`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { data?: { slots: Slot[] }; error?: string };
        if (!response.ok) throw new Error(result.error);
        if (active) setSlots(result.data?.slots ?? []);
      })
      .catch((error: Error) => { if (active) setNotice(error.message || "No se han podido cargar los horarios."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [service.slug, visibleMonth]);
  const dates = useMemo(() => [...new Set(slots.map((slot) => slot.date))], [slots]);
  const date = chosenDate && dates.includes(chosenDate) ? chosenDate : dates[0] ?? null;
  const calendarDays = daysForMonth(visibleMonth);
  const canGoPreviousMonth = visibleMonth > firstBookableMonth;
  const canGoNextMonth = visibleMonth < addMonths(firstBookableMonth, 11);
  const visibleSlots = slots.filter((slot) => slot.date === date);
  const slotStride = Math.max(1, Math.round(service.duracion_minutos / 30));
  const displayedSlots = visibleSlots.filter((_, index) => index % slotStride === 0);
  const selectedSlot = slots.find((slot) => slot.start === selected) ?? null;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selected) { setNotice("Elige primero un horario."); return; }
    setSaving(true); setNotice(null);
    const paid = Boolean(service.precio_cents && service.stripe_price_id);
    const response = await fetch(`/api/mentorias/${service.slug}/${paid ? "pago" : "reservas"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre: name, email, inicio: selected, mensaje: message, inside_life: insideLife }) });
    const result = await response.json() as { data?: { fecha_inicio: string }; url?: string; error?: string };
    setSaving(false);
    if (paid && response.ok && result.url) { window.location.assign(result.url); return; }
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido confirmar la reserva."); return; }
    setNotice(`Reserva confirmada para el ${formatMadrid(result.data.fecha_inicio, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. Te escribiré al email indicado con los detalles.`);
  };
  const isPaid = Boolean(service.precio_cents && service.stripe_price_id);
  const price = service.precio_cents ? new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(service.precio_cents / 100) : null;
  const topics = Array.isArray(service.temas) ? service.temas.filter((topic): topic is string => typeof topic === "string" && topic.length > 0) : [];
  return (
    <main style={page}>
      <div style={shell}>
        <header style={brand}><span>Jorge <b>Lorenzo</b></span><span style={tag}>Reserva de mentoría</span></header>
        <section className={styles.card}>
          <aside className={styles.rail}>
            <div className={styles.photo} role="img" aria-label="Jorge Lorenzo con el trofeo de campeón del mundo de baloncesto"><span>Campeón del Mundo · China 2019</span></div>
            <div className={styles.railIntro}>
              <p style={eyebrow}>{service.acceso === "alumnos" ? "Reserva para alumnos" : "Sesión individual"}</p>
              <h1 style={title}>{service.titulo}</h1>
              <p style={description}>{service.descripcion || "Elige el horario que mejor te encaje y reserva tu sesión."}</p>
              <div style={duration}>{service.duracion_minutos} min <span>·</span> Madrid <span>·</span> {price || "Gratuita"}</div>
            </div>
            {topics.length > 0 && <div className={styles.serviceInfo}>
              <p className={styles.infoHeading}>{service.temas_titulo || "¿Qué podemos trabajar?"}</p>
              <ul>{topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
              {service.temas_cierre && <p className={styles.infoClosing}>{service.temas_cierre}</p>}
            </div>}
          </aside>
          <form onSubmit={submit} className={styles.booking}>
            <section>
              <div className={styles.sectionTop}>
                <div><p style={eyebrow}>01 · Elige un hueco</p><h2 className={styles.stepTitle}>Tu horario</h2></div>
                <span className={styles.timezone}>Hora de Madrid</span>
              </div>
              {loading ? <p style={muted}>Cargando los próximos horarios…</p> : dates.length === 0 ? <p style={muted}>No hay huecos disponibles ahora mismo. Vuelve a comprobarlo más tarde.</p> : <>
                <div className={styles.calendar} aria-label="Selecciona una fecha">
                  <div className={styles.calendarNav}>
                    <button type="button" aria-label="Mes anterior" disabled={!canGoPreviousMonth} onClick={() => { setLoading(true); setSlots([]); setDate(null); setSelected(null); setVisibleMonth((month) => addMonths(month, -1)); }}>←</button>
                    <strong>{formatMadrid(`${visibleMonth}-01T12:00:00Z`, { month: "long", year: "numeric" })}</strong>
                    <button type="button" aria-label="Mes siguiente" disabled={!canGoNextMonth} onClick={() => { setLoading(true); setSlots([]); setDate(null); setSelected(null); setVisibleMonth((month) => addMonths(month, 1)); }}>→</button>
                  </div>
                  <div className={styles.calendarWeekdays}>{weekdayLabels.map((weekday) => <span key={weekday}>{weekday}</span>)}</div>
                  <div className={styles.calendarGrid}>
                    {calendarDays.map((day, index) => {
                      if (!day) return <span className={styles.calendarBlank} key={`blank-${index}`} aria-hidden="true" />;
                      const available = dates.includes(day);
                      const active = date === day;
                      return <button key={day} type="button" disabled={!available} aria-label={formatMadrid(`${day}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" })} onClick={() => { setDate(day); setSelected(null); }} className={active ? styles.calendarDayActive : available ? styles.calendarDay : styles.calendarDayDisabled}>{Number(day.slice(-2))}</button>;
                    })}
                  </div>
                </div>
                <div className={styles.timeSlots}>
                  <p>Horarios disponibles {date ? `· ${formatMadrid(`${date}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" })}` : ""}</p>
                  <div className={styles.slotGrid}>{displayedSlots.map((slot) => <button key={slot.start} type="button" onClick={() => setSelected(slot.start)} className={selected === slot.start ? styles.slotActive : styles.slot}>{formatMadrid(slot.start, { hour: "2-digit", minute: "2-digit" })}</button>)}</div>
                </div>
                {selectedSlot && <div className={styles.selection}>
                  <p style={eyebrow}>Tu sesión</p>
                  <strong>{formatMadrid(selectedSlot.start, { weekday: "long", day: "numeric", month: "long" })}</strong>
                  <b>{formatMadrid(selectedSlot.start, { hour: "2-digit", minute: "2-digit" })} h</b>
                </div>}
              </>}
            </section>
            <div className={styles.rule} />
            <section>
              <p style={eyebrow}>02 · Tus datos</p><h2 className={styles.stepTitle}>Para confirmar</h2>
              <div className={styles.formGrid}>
                <label style={label}>NOMBRE<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} style={input} placeholder="Cómo quieres que te llame" /></label>
                <label style={label}>EMAIL<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} readOnly={Boolean(usuario)} style={{ ...input, ...(usuario ? { opacity: .75 } : {}) }} placeholder="tu@email.com" /></label>
                <label className={styles.noteLabel} style={label}>NOTA PARA JORGE <span style={{ color: "#78756e", fontWeight: 600 }}>(opcional)</span><textarea maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} style={{ ...input, minHeight: 66, resize: "vertical" }} placeholder="Qué te gustaría trabajar en la sesión…" /></label>
              </div>
              {usuario && <p style={{ ...muted, fontSize: 12 }}>Has iniciado sesión como {usuario.email}: la reserva queda a tu nombre y recibirás aquí los detalles.</p>}
              {service.acceso !== "alumnos" && (
                <label style={consentStyle}>
                  <input type="checkbox" checked={insideLife} onChange={(event) => setInsideLife(event.target.checked)} />
                  <span style={consentText}>{INSIDE_LIFE_CONSENT_TEXT}</span>
                </label>
              )}
            </section>
            {notice && <p role="status" style={{ color: notice.startsWith("Reserva confirmada") ? "#75dfa1" : "#ef9188", fontWeight: 700, lineHeight: 1.5 }}>{notice}</p>}
            <button disabled={saving || !selected || loading} style={{ ...confirm, opacity: saving || !selected || loading ? .55 : 1 }}>{saving ? (isPaid ? "Abriendo pago…" : "Confirmando…") : isPaid ? `Continuar al pago · ${price}` : "Confirmar reserva"}</button>
            <p style={finePrint}>{isPaid ? "Pago seguro con Stripe. El horario queda retenido 30 minutos mientras completas el pago." : "No necesitas crear una cuenta. Tus datos se usan solo para gestionar esta sesión."}</p>
          </form>
        </section>
      </div>
    </main>
  );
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
