"use client";

import { useMemo, useState } from "react";
import { formatMadrid, madridDateTimeToUtc, MentoringService } from "@/lib/mentoria";

type Course = { id: number; titulo: string };
type Availability = { servicio_id: string; dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean };
type Reservation = { id: string; servicio_id: string; nombre: string; email: string; fecha_inicio: string; fecha_fin: string; estado: string; mensaje: string | null };
type Draft = { titulo: string; descripcion: string; duracion_minutos: number; descanso_minutos: number; acceso: "publico" | "alumnos"; curso_id: string; precio_euros: string; stripe_price_id: string };
type WindowDraft = { active: boolean; start: string; end: string };

const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const emptyDraft = (): Draft => ({ titulo: "", descripcion: "", duracion_minutos: 60, descanso_minutos: 15, acceso: "publico", curso_id: "", precio_euros: "", stripe_price_id: "" });
const defaultWindows = (): WindowDraft[] => days.map((_, index) => ({ active: index < 5, start: "09:00", end: "14:00" }));

export default function MentoriasManager({ services: initialServices, availability, courses, reservations: initialReservations }: { services: MentoringService[]; availability: Availability[]; courses: Course[]; reservations: Reservation[] }) {
  const [services, setServices] = useState(initialServices);
  const [reservationItems, setReservationItems] = useState(initialReservations);
  const [selectedId, setSelectedId] = useState<string | null>(initialServices[0]?.id ?? null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [windows, setWindows] = useState<WindowDraft[]>(defaultWindows);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = services.find((service) => service.id === selectedId) ?? null;
  const selectedReservations = useMemo(() => reservationItems.filter((reservation) => reservation.servicio_id === selectedId && reservation.estado === "confirmada" && new Date(reservation.fecha_inicio) > new Date()), [reservationItems, selectedId]);

  const editService = (service: MentoringService) => {
    setSelectedId(service.id); setEditing(true); setNotice(null);
    setDraft({ titulo: service.titulo, descripcion: service.descripcion || "", duracion_minutos: service.duracion_minutos, descanso_minutos: service.descanso_minutos, acceso: service.acceso, curso_id: service.curso_id ? String(service.curso_id) : "", precio_euros: service.precio_cents ? (service.precio_cents / 100).toFixed(2) : "", stripe_price_id: service.stripe_price_id || "" });
    const current = availability.filter((item) => item.servicio_id === service.id);
    setWindows(days.map((_, index) => {
      const item = current.find((window) => window.dia_semana === index + 1);
      return item ? { active: item.activo, start: item.hora_inicio.slice(0, 5), end: item.hora_fin.slice(0, 5) } : { active: false, start: "09:00", end: "14:00" };
    }));
  };
  const newService = () => { setSelectedId(null); setEditing(true); setDraft(emptyDraft()); setWindows(defaultWindows()); setNotice(null); };
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setNotice(null);
    const rawPrice = draft.precio_euros.trim() ? Number(draft.precio_euros.replace(",", ".")) : null;
    const payload = { ...draft, curso_id: draft.curso_id ? Number(draft.curso_id) : null, precio_cents: rawPrice ? Math.round(rawPrice * 100) : null };
    const response = await fetch(selectedId ? `/api/admin/mentorias/${selectedId}` : "/api/admin/mentorias", { method: selectedId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { data?: MentoringService; error?: string };
    if (!response.ok || !result.data) { setSaving(false); setNotice(result.error || "No se ha podido guardar el servicio."); return; }
    const service = result.data;
    const availabilityResponse = await fetch(`/api/admin/mentorias/${service.id}/disponibilidad`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ windows: windows.map((window, index) => ({ dia_semana: index + 1, hora_inicio: window.start, hora_fin: window.end, activo: window.active })) }) });
    const availabilityResult = await availabilityResponse.json() as { error?: string };
    setSaving(false);
    if (!availabilityResponse.ok) { setNotice(availabilityResult.error || "El servicio se ha guardado, pero no sus horarios."); return; }
    setServices((current) => selectedId ? current.map((item) => item.id === service.id ? service : item) : [service, ...current]);
    setSelectedId(service.id); setEditing(false); setNotice("Servicio y disponibilidad guardados.");
  };
  const toggleService = async (service: MentoringService) => {
    const response = await fetch(`/api/admin/mentorias/${service.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activo: !service.activo }) });
    const result = await response.json() as { data?: MentoringService; error?: string };
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido actualizar el servicio."); return; }
    setServices((current) => current.map((item) => item.id === service.id ? result.data! : item));
  };
  const deleteService = async (service: MentoringService) => {
    if (!window.confirm(`¿Eliminar “${service.titulo}”? Solo se podrá eliminar si todavía no tiene reservas.`)) return;
    const response = await fetch(`/api/admin/mentorias/${service.id}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    if (!response.ok) { setNotice(result.error || "No se ha podido eliminar el servicio."); return; }
    setServices((current) => current.filter((item) => item.id !== service.id));
    setSelectedId(null); setEditing(false); setNotice("Servicio eliminado.");
  };
  const updateReservation = async (id: string, payload: Record<string, string | boolean>) => {
    setNotice(null);
    const response = await fetch(`/api/admin/mentorias/reservas/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { data?: Partial<Reservation>; error?: string };
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido actualizar la reserva."); return false; }
    setReservationItems((current) => current.map((item) => item.id === id ? { ...item, ...result.data } : item));
    setNotice(payload.estado === "cancelada" ? "Reserva cancelada y aviso enviado." : payload.fecha_inicio ? "Reserva reprogramada y aviso enviado." : "Email enviado a la persona que reservó.");
    return true;
  };

  const paid = Boolean(draft.precio_euros || draft.stripe_price_id);
  return <main style={page}>
    <div style={top}><div><p style={eyebrow}>Agenda propia</p><h1 style={title}>Mentorías y reservas</h1><p style={intro}>Configura los servicios, sus franjas y quién puede reservar. Los huecos se bloquean automáticamente al confirmarse.</p></div><button onClick={newService} style={primary}>+ Nuevo servicio</button></div>
    {notice && <p role="status" style={{ ...noticeStyle, color: notice.startsWith("No se") ? "#ef9188" : "#65df9b" }}>{notice}</p>}
    <div style={grid}>
      <aside style={listPanel}><div style={panelHeader}><p style={eyebrow}>Servicios</p><span style={count}>{services.length}</span></div>{services.length === 0 ? <p style={muted}>Crea tu primer servicio de mentoría.</p> : services.map((service) => <button key={service.id} onClick={() => editService(service)} style={{ ...serviceRow, borderColor: selectedId === service.id ? "rgba(213,178,84,.65)" : "rgba(255,255,255,.09)", background: selectedId === service.id ? "#211f18" : "#181a20" }}><span><strong style={{ color: "#fff", display: "block", fontSize: 14 }}>{service.titulo}</strong><small style={muted}>{service.duracion_minutos} min · {service.acceso === "alumnos" ? "Solo alumnos" : "Abierto"}</small></span><i style={{ ...status, background: service.activo ? "#65df9b" : "#777" }} /></button>)}</aside>
      <section style={mainPanel}>{editing ? <form onSubmit={save} style={{ display: "grid", gap: 20 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}><div><p style={eyebrow}>{selectedId ? "Editar servicio" : "Nuevo servicio"}</p><h2 style={sectionTitle}>{selectedId ? "Ajusta la sesión" : "Define la sesión"}</h2></div><button type="button" onClick={() => setEditing(false)} style={quiet}>Cancelar</button></div><div style={formGrid}><label style={label}>NOMBRE DEL SERVICIO<input required minLength={3} maxLength={120} value={draft.titulo} onChange={(event) => setDraft({ ...draft, titulo: event.target.value })} placeholder="Ej. Mentoría individual" style={input} /></label><label style={label}>DURACIÓN (MIN)<input type="number" min="15" max="240" step="5" value={draft.duracion_minutos} onChange={(event) => setDraft({ ...draft, duracion_minutos: Number(event.target.value) })} style={input} /></label><label style={label}>DESCANSO ENTRE SESIONES (MIN)<input type="number" min="0" max="120" step="5" value={draft.descanso_minutos} onChange={(event) => setDraft({ ...draft, descanso_minutos: Number(event.target.value) })} style={input} /></label><label style={{ ...label, gridColumn: "1 / -1" }}>DESCRIPCIÓN PARA LA PERSONA QUE RESERVA<textarea maxLength={500} value={draft.descripcion} onChange={(event) => setDraft({ ...draft, descripcion: event.target.value })} placeholder="Qué se trabajará en esta sesión…" style={{ ...input, minHeight: 72, resize: "vertical" }} /></label></div><div style={accessBox}><div><p style={eyebrow}>Acceso</p><p style={{ marginTop: 5, color: "#b9b4aa", fontSize: 13 }}>Puede reservar cualquier persona o solo quien haya comprado un curso.</p></div><div style={{ display: "grid", gap: 9 }}><label style={radio}><input type="radio" checked={draft.acceso === "publico"} onChange={() => setDraft({ ...draft, acceso: "publico", curso_id: "" })} /> Abierto para todos</label><label style={radio}><input type="radio" checked={draft.acceso === "alumnos"} onChange={() => setDraft({ ...draft, acceso: "alumnos" })} /> Solo alumnos</label>{draft.acceso === "alumnos" && <select required value={draft.curso_id} onChange={(event) => setDraft({ ...draft, curso_id: event.target.value })} style={input}><option value="">Elige el curso</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.titulo}</option>)}</select>}</div></div><div style={paymentBox}><div><p style={eyebrow}>Pago</p><p style={{ marginTop: 5, color: "#b9b4aa", fontSize: 13 }}>Déjalo vacío si es gratuito. Para cobrar, crea antes el precio en Stripe y pega su Price ID.</p></div><div style={{ display: "grid", gridTemplateColumns: "135px minmax(0, 1fr)", gap: 10 }}><label style={label}>PRECIO (€)<input type="number" min="0.5" step="0.01" value={draft.precio_euros} onChange={(event) => setDraft({ ...draft, precio_euros: event.target.value })} placeholder="Gratis" style={input} /></label><label style={label}>STRIPE PRICE ID<input value={draft.stripe_price_id} onChange={(event) => setDraft({ ...draft, stripe_price_id: event.target.value })} placeholder="price_…" style={input} /></label></div>{paid && <p style={{ ...muted, color: "#e1bd52" }}>La reserva se mantendrá 30 min mientras la persona completa el pago.</p>}</div><div><p style={eyebrow}>Franjas semanales · hora de Madrid</p><p style={{ ...muted, margin: "5px 0 13px" }}>Puedes editar cada día. Los huecos se ofrecen cada 15 minutos dentro de estas franjas.</p><div style={windowsGrid}>{windows.map((window, index) => <div key={days[index]} style={{ ...dayRow, opacity: window.active ? 1 : .48 }}><label style={{ display: "flex", alignItems: "center", gap: 9, color: "#f3eee4", fontSize: 13, fontWeight: 700 }}><input type="checkbox" checked={window.active} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, active: event.target.checked } : item))} />{days[index]}</label><input disabled={!window.active} type="time" value={window.start} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, start: event.target.value } : item))} style={timeInput} /><span style={{ color: "#8a8f9a" }}>a</span><input disabled={!window.active} type="time" value={window.end} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, end: event.target.value } : item))} style={timeInput} /></div>)}</div></div><div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid rgba(255,255,255,.1)", paddingTop: 18 }}><button disabled={saving} style={{ ...primary, opacity: saving ? .7 : 1 }}>{saving ? "Guardando…" : "Guardar agenda"}</button></div></form> : selected ? <ServiceOverview service={selected} windows={availability.filter((window) => window.servicio_id === selected.id)} reservations={selectedReservations} onEdit={() => editService(selected)} onToggle={() => void toggleService(selected)} onDelete={() => void deleteService(selected)} onReservationUpdate={updateReservation} /> : <div style={empty}><p style={eyebrow}>Tu agenda</p><h2 style={sectionTitle}>Crea un servicio para empezar</h2><p style={muted}>Por ejemplo: mentoría de 60 minutos, revisión de partido o sesión de seguimiento para alumnos.</p><button onClick={newService} style={primary}>Crear servicio</button></div>}</section>
    </div>
  </main>;
}

function madridInputValue(value: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value)).replace(" ", "T");
}

function ReservationActions({ reservation, onUpdate }: { reservation: Reservation; onUpdate: (id: string, payload: Record<string, string | boolean>) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState(() => madridInputValue(reservation.fecha_inicio));
  const [saving, setSaving] = useState(false);
  const reprogram = async () => {
    if (!when) return;
    setSaving(true);
    const utc = madridDateTimeToUtc(when.slice(0, 10), when.slice(11, 16)).toISOString();
    const ok = await onUpdate(reservation.id, { fecha_inicio: utc });
    setSaving(false);
    if (ok) setOpen(false);
  };
  return <div style={{ display: "grid", gap: 8, justifyItems: "end" }}><div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: "flex-end" }}><button type="button" onClick={() => setOpen((value) => !value)} style={quiet}>Reprogramar</button><button type="button" onClick={() => void onUpdate(reservation.id, { reenviar_confirmacion: true })} style={quiet}>Reenviar email</button><button type="button" onClick={() => { if (window.confirm(`¿Cancelar la reserva de ${reservation.nombre} y enviarle el aviso?`)) void onUpdate(reservation.id, { estado: "cancelada" }); }} style={{ ...quiet, color: "#ef9188" }}>Cancelar</button></div>{open && <div style={reschedulePanel}><label style={label}>NUEVA FECHA Y HORA · MADRID<input type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} style={input} /></label><p style={{ ...muted, fontSize: 11 }}>Solo se guardará si el hueco sigue libre. La persona recibirá el cambio por email.</p><button type="button" disabled={saving} onClick={() => void reprogram()} style={{ ...primary, width: "100%" }}>{saving ? "Actualizando…" : "Guardar y avisar"}</button></div>}</div>;
}

function ServiceOverview({ service, windows, reservations, onEdit, onToggle, onDelete, onReservationUpdate }: { service: MentoringService; windows: Availability[]; reservations: Reservation[]; onEdit: () => void; onToggle: () => void; onDelete: () => void; onReservationUpdate: (id: string, payload: Record<string, string | boolean>) => Promise<boolean> }) {
  return <div style={{ display: "grid", gap: 22 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start" }}><div><p style={eyebrow}>{service.activo ? "Disponible para reservar" : "Pausado"}</p><h2 style={sectionTitle}>{service.titulo}</h2><p style={muted}>{service.descripcion || "Sin descripción todavía."}</p></div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><a href={`/mentoria/${service.slug}`} target="_blank" rel="noreferrer" style={{ ...quiet, textDecoration: "none" }}>Abrir enlace</a><button onClick={onToggle} style={quiet}>{service.activo ? "Pausar" : "Activar"}</button><button onClick={onEdit} style={primary}>Editar agenda</button><button onClick={onDelete} style={{ ...quiet, color: "#ef9188" }}>Eliminar</button></div></div><div style={facts}><div><small style={eyebrow}>Duración</small><strong>{service.duracion_minutos} min</strong></div><div><small style={eyebrow}>Acceso</small><strong>{service.acceso === "alumnos" ? "Solo alumnos" : "Abierto"}</strong></div><div><small style={eyebrow}>Franjas activas</small><strong>{windows.length} días</strong></div></div><div><p style={eyebrow}>Próximas reservas</p>{reservations.length === 0 ? <p style={{ ...muted, marginTop: 9 }}>Aún no hay reservas para este servicio.</p> : <div style={{ display: "grid", gap: 8, marginTop: 11 }}>{reservations.slice(0, 8).map((reservation) => <div key={reservation.id} style={bookingRow}><div><strong style={{ color: "#fff" }}>{reservation.nombre}</strong><span style={muted}>{reservation.email}</span>{reservation.mensaje && <span style={{ ...muted, fontSize: 11, marginTop: 4 }}>“{reservation.mensaje}”</span>}</div><div style={{ display: "grid", gap: 7, justifyItems: "end" }}><strong style={{ color: "#e1bd52", fontSize: 13 }}>{formatMadrid(reservation.fecha_inicio, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong><ReservationActions reservation={reservation} onUpdate={onReservationUpdate} /></div></div>)}</div>}</div></div>;
}

const page: React.CSSProperties = { maxWidth: 1180, margin: "0 auto", padding: "44px 30px 80px" };
const top: React.CSSProperties = { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, marginBottom: 28 };
const eyebrow: React.CSSProperties = { margin: 0, color: "#d5b254", fontSize: 11, fontWeight: 800, letterSpacing: 1.15, textTransform: "uppercase" };
const title: React.CSSProperties = { margin: "7px 0", color: "#fff", fontSize: "clamp(30px, 4vw, 48px)", letterSpacing: "-.04em" };
const intro: React.CSSProperties = { margin: 0, color: "#9fa2aa", maxWidth: 680, lineHeight: 1.55 };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "300px minmax(0, 1fr)", gap: 18, alignItems: "start" };
const listPanel: React.CSSProperties = { padding: 14, background: "#16191f", border: "1px solid rgba(255,255,255,.1)", borderRadius: 11, display: "grid", gap: 8 };
const mainPanel: React.CSSProperties = { minHeight: 510, padding: 26, background: "#16191f", border: "1px solid rgba(213,178,84,.35)", borderRadius: 11 };
const panelHeader: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 4px 9px" };
const count: React.CSSProperties = { color: "#d5b254", fontSize: 12, fontWeight: 800, border: "1px solid rgba(213,178,84,.4)", borderRadius: 99, padding: "3px 7px" };
const serviceRow: React.CSSProperties = { cursor: "pointer", padding: "12px", textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, borderWidth: 1, borderStyle: "solid", borderRadius: 8, font: "inherit" };
const status: React.CSSProperties = { width: 7, height: 7, borderRadius: "50%", display: "block", flexShrink: 0 };
const primary: React.CSSProperties = { border: "1px solid #d5b254", borderRadius: 6, background: "#d5b254", color: "#171717", padding: "10px 14px", font: "inherit", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const quiet: React.CSSProperties = { border: "1px solid #3a3d43", borderRadius: 6, background: "transparent", color: "#c8c2b7", padding: "9px 12px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const sectionTitle: React.CSSProperties = { margin: "6px 0", color: "#fff", fontSize: 25, letterSpacing: "-.025em" };
const muted: React.CSSProperties = { margin: 0, color: "#a7a39b", fontSize: 13, lineHeight: 1.5 };
const noticeStyle: React.CSSProperties = { margin: "-10px 0 16px", fontSize: 13, fontWeight: 700 };
const formGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 150px 185px", gap: 12 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#a7a39b", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { boxSizing: "border-box", width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#f4efe5", padding: "11px 12px", font: "inherit", fontSize: 14, outline: "none" };
const accessBox: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(220px,.8fr)", gap: 20, padding: 17, border: "1px solid rgba(213,178,84,.28)", borderRadius: 9, background: "#211f18" };
const paymentBox: React.CSSProperties = { display: "grid", gap: 13, padding: 17, border: "1px solid rgba(213,178,84,.28)", borderRadius: 9, background: "#211f18" };
const radio: React.CSSProperties = { color: "#ebe7de", fontSize: 13, display: "flex", alignItems: "center", gap: 7 };
const windowsGrid: React.CSSProperties = { display: "grid", gap: 7 };
const dayRow: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(130px,1fr) 115px 15px 115px", alignItems: "center", gap: 8, padding: "9px 10px", border: "1px solid rgba(255,255,255,.09)", borderRadius: 7, background: "#181a20" };
const timeInput: React.CSSProperties = { background: "#101114", color: "#f3eee4", border: "1px solid #383b40", borderRadius: 5, padding: "7px", font: "inherit", fontSize: 13 };
const facts: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 };
const bookingRow: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 14, padding: "12px", background: "#181a20", border: "1px solid rgba(255,255,255,.1)", borderRadius: 7 };
const reschedulePanel: React.CSSProperties = { width: 252, display: "grid", gap: 9, padding: 11, background: "#101114", border: "1px solid rgba(213,178,84,.3)", borderRadius: 7, textAlign: "left" };
const empty: React.CSSProperties = { minHeight: 380, display: "grid", alignContent: "center", justifyItems: "start", gap: 13, maxWidth: 450 };
