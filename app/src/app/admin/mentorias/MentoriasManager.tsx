"use client";

import { useMemo, useState } from "react";
import { formatMadrid, MentoringService } from "@/lib/mentoria";

type Course = { id: number; titulo: string };
type Availability = { dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean };
type Reservation = { id: string; servicio_id: string; nombre: string; email: string; fecha_inicio: string; estado: string };
type ScheduleBlock = { id: string; inicio: string; fin: string; motivo: string | null };
type Draft = {
  titulo: string; descripcion: string; duracion_minutos: number; descanso_minutos: number;
  acceso: "publico" | "alumnos"; curso_id: string; precio_euros: string; stripe_price_id: string; orden: number;
  imagen_url: string | null; temas_titulo: string; temas: string; temas_cierre: string;
};
type WindowDraft = { active: boolean; start: string; end: string };

const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const sorted = (items: MentoringService[]) => [...items].sort((a, b) => a.orden - b.orden || a.titulo.localeCompare(b.titulo));
const emptyDraft = (orden: number): Draft => ({ titulo: "", descripcion: "", duracion_minutos: 60, descanso_minutos: 15, acceso: "publico", curso_id: "", precio_euros: "", stripe_price_id: "", orden, imagen_url: null, temas_titulo: "¿Qué podemos trabajar?", temas: "", temas_cierre: "" });
const defaultWindows = (): WindowDraft[] => days.map((_, index) => ({ active: index < 5, start: "09:00", end: "14:00" }));

export default function MentoriasManager({ services: initialServices, availability: initialAvailability, courses, reservations, blocks: initialBlocks }: { services: MentoringService[]; availability: Availability[]; courses: Course[]; reservations: Reservation[]; blocks: ScheduleBlock[] }) {
  const [services, setServices] = useState(() => sorted(initialServices));
  const [availability, setAvailability] = useState<Availability[]>(initialAvailability);
  const [blocks, setBlocks] = useState<ScheduleBlock[]>(initialBlocks);
  const [selectedId, setSelectedId] = useState<string | null>(() => sorted(initialServices)[0]?.id ?? null);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(initialServices.length + 1));
  const [windows, setWindows] = useState<WindowDraft[]>(defaultWindows);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = services.find((service) => service.id === selectedId) ?? null;
  const selectedReservations = useMemo(() => reservations.filter((reservation) => reservation.servicio_id === selectedId && reservation.estado === "confirmada" && new Date(reservation.fecha_inicio) > new Date()), [reservations, selectedId]);

  const editService = (service: MentoringService) => {
    setSelectedId(service.id); setEditing(true); setNotice(null);
    setDraft({ titulo: service.titulo, descripcion: service.descripcion || "", duracion_minutos: service.duracion_minutos, descanso_minutos: service.descanso_minutos, acceso: service.acceso, curso_id: service.curso_id ? String(service.curso_id) : "", precio_euros: service.precio_cents ? (service.precio_cents / 100).toFixed(2) : "", stripe_price_id: service.stripe_price_id || "", orden: service.orden, imagen_url: service.imagen_url, temas_titulo: service.temas_titulo || "¿Qué podemos trabajar?", temas: (service.temas || []).join("\n"), temas_cierre: service.temas_cierre || "" });
    const current = availability;
    setWindows(days.map((_, index) => {
      const item = current.find((window) => window.dia_semana === index + 1);
      return item ? { active: item.activo, start: item.hora_inicio.slice(0, 5), end: item.hora_fin.slice(0, 5) } : { active: false, start: "09:00", end: "14:00" };
    }));
  };

  const newService = () => {
    setSelectedId(null); setEditing(true);
    setDraft(emptyDraft(Math.max(0, ...services.map((service) => service.orden)) + 1));
    setWindows(days.map((_, index) => {
      const item = availability.find((window) => window.dia_semana === index + 1);
      return item ? { active: item.activo, start: item.hora_inicio.slice(0, 5), end: item.hora_fin.slice(0, 5) } : { active: false, start: "09:00", end: "14:00" };
    })); setNotice(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setNotice(null);
    const rawPrice = draft.precio_euros.trim() ? Number(draft.precio_euros.replace(",", ".")) : null;
    const payload = { ...draft, curso_id: draft.curso_id ? Number(draft.curso_id) : null, precio_cents: rawPrice ? Math.round(rawPrice * 100) : null, temas: draft.temas.split("\n").map((topic) => topic.trim()).filter(Boolean) };
    const response = await fetch(selectedId ? `/api/admin/mentorias/${selectedId}` : "/api/admin/mentorias", { method: selectedId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { data?: MentoringService; error?: string };
    if (!response.ok || !result.data) { setSaving(false); setNotice(result.error || "No se ha podido guardar el servicio."); return; }
    const service = result.data;
    const availabilityResponse = selectedId ? await fetch("/api/admin/mentorias/disponibilidad", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ windows: windows.map((window, index) => ({ dia_semana: index + 1, hora_inicio: window.start, hora_fin: window.end, activo: window.active })) }) }) : null;
    const availabilityResult = availabilityResponse ? await availabilityResponse.json() as { data?: Availability[]; error?: string } : null;
    setSaving(false);
    if (availabilityResponse && (!availabilityResponse.ok || !availabilityResult)) { setNotice(availabilityResult?.error || "El servicio se ha guardado, pero no la agenda compartida."); return; }
    if (availabilityResult) setAvailability(availabilityResult.data ?? []);
    setServices((current) => sorted(selectedId ? current.map((item) => item.id === service.id ? service : item) : [...current, service]));
    setSelectedId(service.id); setEditing(false); setNotice(selectedId ? "Servicio y agenda común guardados." : "Servicio creado. Mantiene la agenda común.");
  };

  const updateService = async (id: string, payload: Record<string, unknown>) => {
    const response = await fetch(`/api/admin/mentorias/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { data?: MentoringService; error?: string };
    if (!response.ok || !result.data) throw new Error(result.error || "No se ha podido actualizar el servicio.");
    return result.data;
  };

  const uploadImage = async (file: File | null) => {
    if (!file || !selectedId) return;
    setSaving(true);
    setNotice(null);
    const form = new FormData();
    form.set("imagen", file);
    const response = await fetch(`/api/admin/mentorias/${selectedId}/imagen`, { method: "POST", body: form });
    const result = await response.json() as { data?: MentoringService; error?: string };
    setSaving(false);
    if (!response.ok || !result.data) {
      setNotice(result.error || "No se ha podido subir la imagen.");
      return;
    }
    setDraft((current) => ({ ...current, imagen_url: result.data!.imagen_url }));
    setServices((current) => current.map((item) => item.id === result.data!.id ? result.data! : item));
    setNotice("Imagen actualizada.");
  };

  const moveService = async (service: MentoringService, direction: -1 | 1) => {
    const current = sorted(services);
    const from = current.findIndex((item) => item.id === service.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= current.length) return;
    const other = current[to];
    setSaving(true); setNotice(null);
    try {
      const [moved, swapped] = await Promise.all([updateService(service.id, { orden: other.orden }), updateService(other.id, { orden: service.orden })]);
      setServices((items) => sorted(items.map((item) => item.id === moved.id ? moved : item.id === swapped.id ? swapped : item)));
      setNotice("Orden público actualizado.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "No se ha podido cambiar el orden.");
    } finally {
      setSaving(false);
    }
  };

  const toggleService = async (service: MentoringService) => {
    try {
      const updated = await updateService(service.id, { activo: !service.activo });
      setServices((current) => current.map((item) => item.id === service.id ? updated : item));
      setNotice(updated.activo ? "Servicio activado." : "Servicio pausado.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "No se ha podido actualizar el servicio.");
    }
  };

  const deleteService = async (service: MentoringService) => {
    if (!window.confirm(`¿Eliminar “${service.titulo}”? Solo se podrá eliminar si todavía no tiene reservas.`)) return;
    const response = await fetch(`/api/admin/mentorias/${service.id}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    if (!response.ok) { setNotice(result.error || "No se ha podido eliminar el servicio."); return; }
    const remaining = services.filter((item) => item.id !== service.id);
    setServices(remaining); setSelectedId(remaining[0]?.id ?? null); setEditing(false); setNotice("Servicio eliminado.");
  };

  const createBlock = async (payload: { inicioFecha: string; inicioHora: string; finFecha: string; finHora: string; motivo: string }) => {
    const response = await fetch("/api/admin/mentorias/bloqueos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { data?: ScheduleBlock; error?: string };
    if (!response.ok || !result.data) throw new Error(result.error || "No se ha podido bloquear la fecha.");
    setBlocks((current) => [...current, result.data!].sort((a, b) => a.inicio.localeCompare(b.inicio)));
  };

  const deleteBlock = async (id: string) => {
    const response = await fetch(`/api/admin/mentorias/bloqueos/${id}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error || "No se ha podido eliminar el bloqueo.");
    setBlocks((current) => current.filter((block) => block.id !== id));
  };

  return <main style={page}>
    <header style={top}>
      <div><p style={eyebrow}>Agenda propia</p><h1 style={title}>Mentorías y reservas</h1><p style={intro}>Organiza tu oferta y deja cada sesión lista para reservar.</p></div>
      <button onClick={newService} style={primary}>+ Nuevo servicio</button>
    </header>
    {notice && <p role="status" style={{ ...noticeStyle, color: notice.includes("guardado") || notice.includes("actualizado") || notice.includes("activado") ? "#65df9b" : "#ef9188" }}>{notice}</p>}
    <div style={grid}>
      <aside style={listPanel} aria-label="Servicios de mentoría">
        <div style={panelHeader}><div><p style={eyebrow}>Servicios</p><p style={smallHelp}>El orden que verá quien reserva</p></div><span style={count}>{services.length}</span></div>
        {services.length === 0 ? <p style={muted}>Crea tu primer servicio de mentoría.</p> : services.map((service, index) => <div key={service.id} style={{ ...serviceCard, borderColor: selectedId === service.id ? "rgba(213,178,84,.72)" : "rgba(255,255,255,.09)", background: selectedId === service.id ? "#211f18" : "#181a20" }}>
          <button onClick={() => editService(service)} style={serviceSelect} aria-label={`Editar ${service.titulo}`}><span style={serviceNumber}>{String(index + 1).padStart(2, "0")}</span><span style={{ minWidth: 0, flex: 1 }}><strong style={serviceName}>{service.titulo}</strong><span style={serviceMeta}><small style={muted}>{service.duracion_minutos} min · {service.acceso === "alumnos" ? "Solo alumnos" : "Abierto"}</small><small style={{ ...statusTag, color: service.activo ? "#67d99b" : "#aaa69e", borderColor: service.activo ? "rgba(103,217,155,.35)" : "rgba(170,166,158,.28)" }}>{service.activo ? "Activa" : "Pausada"}</small></span></span></button>
          <div style={orderActions}><button type="button" onClick={() => void moveService(service, -1)} disabled={saving || index === 0} style={iconButton} title="Subir en el orden público" aria-label={`Subir ${service.titulo}`}>↑</button><button type="button" onClick={() => void moveService(service, 1)} disabled={saving || index === services.length - 1} style={iconButton} title="Bajar en el orden público" aria-label={`Bajar ${service.titulo}`}>↓</button></div>
        </div>)}
      </aside>
      <section style={mainPanel}>{editing ? <ServiceForm selectedId={selectedId} draft={draft} windows={windows} courses={courses} saving={saving} blocks={blocks} setDraft={setDraft} setWindows={setWindows} onUpload={uploadImage} onCreateBlock={createBlock} onDeleteBlock={deleteBlock} onCancel={() => setEditing(false)} onSubmit={save} /> : selected ? <ServiceOverview service={selected} reservations={selectedReservations} onEdit={() => editService(selected)} onToggle={() => void toggleService(selected)} onDelete={() => void deleteService(selected)} /> : <div style={empty}><p style={eyebrow}>Tu agenda</p><h2 style={sectionTitle}>Crea un servicio para empezar</h2><p style={muted}>Por ejemplo: mentoría individual, revisión de partido o sesión de seguimiento para alumnos.</p><button onClick={newService} style={primary}>Crear servicio</button></div>}</section>
    </div>
  </main>;
}

function FormSectionHeading({ number, title, description }: { number: string; title: string; description: string }) {
  return <div style={formSectionHeading}><span style={formSectionNumber}>{number}</span><div><p style={eyebrow}>{title}</p><p style={{ ...muted, marginTop: 4 }}>{description}</p></div></div>;
}

function ServiceForm({ selectedId, draft, windows, courses, saving, blocks, setDraft, setWindows, onUpload, onCreateBlock, onDeleteBlock, onCancel, onSubmit }: { selectedId: string | null; draft: Draft; windows: WindowDraft[]; courses: Course[]; saving: boolean; blocks: ScheduleBlock[]; setDraft: React.Dispatch<React.SetStateAction<Draft>>; setWindows: React.Dispatch<React.SetStateAction<WindowDraft[]>>; onUpload: (file: File | null) => void; onCreateBlock: (payload: { inicioFecha: string; inicioHora: string; finFecha: string; finHora: string; motivo: string }) => Promise<void>; onDeleteBlock: (id: string) => Promise<void>; onCancel: () => void; onSubmit: (event: React.FormEvent) => void }) {
  const paid = Boolean(draft.precio_euros || draft.stripe_price_id);
  return <form onSubmit={onSubmit} style={{ display: "grid", gap: 16 }}>
    <div style={formHeader}><div><p style={eyebrow}>{selectedId ? "Editando servicio" : "Nuevo servicio"}</p><h2 style={sectionTitle}>{selectedId ? draft.titulo || "Ajusta la sesión" : "Define la sesión"}</h2></div><div style={headerActions}><button type="button" onClick={onCancel} style={quiet}>Cancelar</button></div></div>
    <section style={sectionBox}><FormSectionHeading number="01" title="Datos de la sesión" description="El nombre, duración y texto que verá la persona al reservar." /><div style={formGrid}><label style={label}>NOMBRE DEL SERVICIO<input required minLength={3} maxLength={120} value={draft.titulo} onChange={(event) => setDraft({ ...draft, titulo: event.target.value })} placeholder="Ej. Mentoría individual" style={input} /></label><label style={label}>DURACIÓN (MIN)<input type="number" min="15" max="240" step="5" value={draft.duracion_minutos} onChange={(event) => setDraft({ ...draft, duracion_minutos: Number(event.target.value) })} style={input} /></label><label style={label}>DESCANSO ENTRE SESIONES (MIN)<input type="number" min="0" max="120" step="5" value={draft.descanso_minutos} onChange={(event) => setDraft({ ...draft, descanso_minutos: Number(event.target.value) })} style={input} /></label><label style={{ ...label, gridColumn: "1 / -1" }}>DESCRIPCIÓN PARA LA PERSONA QUE RESERVA<textarea maxLength={500} value={draft.descripcion} onChange={(event) => setDraft({ ...draft, descripcion: event.target.value })} placeholder="Qué se trabajará en esta sesión…" style={{ ...input, minHeight: 72, resize: "vertical" }} /></label></div></section>
    <section style={sectionBox}><FormSectionHeading number="02" title="Presentación pública" description="La imagen y los puntos que aparecerán en la tarjeta de mentorías." />{selectedId ? <div style={presentationBox}><div style={presentationHeader}><p style={{ ...muted, maxWidth: 520 }}>Usa una imagen tuya en acción y resume lo que se puede trabajar en la sesión.</p><label style={uploadLabel}>Subir imagen<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void onUpload(event.target.files?.[0] || null); event.currentTarget.value = ""; }} hidden /></label></div><div style={presentationGrid}><div>{draft.imagen_url ? <img src={draft.imagen_url} alt="Vista previa de la mentoría" style={presentationImage} /> : <div style={imageEmpty}>Todavía no hay imagen</div>}<p style={{ ...muted, marginTop: 7, fontSize: 11 }}>JPG, PNG o WEBP · máximo 5 MB</p></div><div style={{ display: "grid", gap: 12 }}><label style={label}>TÍTULO DE LOS TEMAS<input value={draft.temas_titulo} maxLength={80} onChange={(event) => setDraft({ ...draft, temas_titulo: event.target.value })} style={input} /></label><label style={label}>BULLETS · UNO POR LÍNEA<textarea value={draft.temas} maxLength={1120} onChange={(event) => setDraft({ ...draft, temas: event.target.value })} placeholder="Ej. Scouting y preparación de partidos" style={{ ...input, minHeight: 118, resize: "vertical" }} /></label><label style={label}>FRASE DE CIERRE<input value={draft.temas_cierre} maxLength={280} onChange={(event) => setDraft({ ...draft, temas_cierre: event.target.value })} style={input} /></label></div></div></div> : <div style={presentationHint}>Guarda el servicio primero. Después podrás añadir su imagen y los bullets desde este mismo formulario.</div>}</section>
    <section style={sectionBox}>
      <FormSectionHeading number="03" title="Pago" description="Precio y cobro de esta sesión." />
      <div style={paymentStrip}>
        <label style={{ ...label, minWidth: 130 }}>PRECIO (€)<input type="number" min="0.5" step="0.01" value={draft.precio_euros} onChange={(event) => setDraft({ ...draft, precio_euros: event.target.value })} placeholder="Gratis" style={input} /></label>
        <label style={{ ...label, flex: 1 }}>STRIPE PRICE ID<input value={draft.stripe_price_id} onChange={(event) => setDraft({ ...draft, stripe_price_id: event.target.value })} placeholder="price_…" style={input} /></label>
        <div style={accessInline}><span style={eyebrow}>Acceso</span><label style={radio}><input type="radio" checked={draft.acceso === "publico"} onChange={() => setDraft({ ...draft, acceso: "publico", curso_id: "" })} /> Abierto</label><label style={radio}><input type="radio" checked={draft.acceso === "alumnos"} onChange={() => setDraft({ ...draft, acceso: "alumnos" })} /> Alumnos</label>{draft.acceso === "alumnos" && <select required value={draft.curso_id} onChange={(event) => setDraft({ ...draft, curso_id: event.target.value })} style={input}><option value="">Elige el curso</option>{courses.map((course) => <option value={course.id} key={course.id}>{course.titulo}</option>)}</select>}</div>
      </div>
      {paid && <p style={{ ...muted, color: "#e1bd52" }}>El hueco se guarda 30 min mientras se completa el pago.</p>}
    </section>
    <section style={sectionBox}><FormSectionHeading number="04" title="Horario disponible" description="Agenda única: cualquier cambio se aplica a todos los servicios, en hora de Madrid." /><div style={windowsGrid}>{windows.map((window, index) => <div key={days[index]} style={{ ...dayRow, opacity: window.active ? 1 : 0.48 }}><label style={dayLabel}><input type="checkbox" checked={window.active} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, active: event.target.checked } : item))} />{days[index]}</label><input disabled={!window.active} type="time" value={window.start} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, start: event.target.value } : item))} style={timeInput} /><span style={{ color: "#8a8f9a" }}>a</span><input disabled={!window.active} type="time" value={window.end} onChange={(event) => setWindows(windows.map((item, itemIndex) => itemIndex === index ? { ...item, end: event.target.value } : item))} style={timeInput} /></div>)}</div></section>
    <section style={sectionBox}><FormSectionHeading number="05" title="Cierres de agenda" description="Bloquea un día completo o una franja para todos los servicios." /><ScheduleBlocks blocks={blocks} onCreate={onCreateBlock} onDelete={onDeleteBlock} /></section>
    <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid rgba(255,255,255,.1)", paddingTop: 18 }}><button disabled={saving} style={{ ...primary, opacity: saving ? 0.7 : 1 }}>{saving ? "Guardando…" : "Guardar cambios"}</button></div>
  </form>;
}

function ScheduleBlocks({ blocks, onCreate, onDelete }: { blocks: ScheduleBlock[]; onCreate: (payload: { inicioFecha: string; inicioHora: string; finFecha: string; finHora: string; motivo: string }) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const today = new Date().toISOString().slice(0, 10);
  const [inicioFecha, setInicioFecha] = useState(today);
  const [finFecha, setFinFecha] = useState(today);
  const [inicioHora, setInicioHora] = useState("09:00");
  const [finHora, setFinHora] = useState("18:00");
  const [motivo, setMotivo] = useState("");
  const [fullDay, setFullDay] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextDay = (date: string) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + 1); return value.toISOString().slice(0, 10); };
  const dateKey = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
  const blockLabel = (block: ScheduleBlock) => {
    const isDay = formatMadrid(block.inicio, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) === "00:00" && formatMadrid(block.fin, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) === "00:00";
    const start = formatMadrid(block.inicio, { day: "numeric", month: "short" });
    const finalMinute = new Date(new Date(block.fin).getTime() - 60_000);
    const end = formatMadrid(finalMinute, { day: "numeric", month: "short" });
    if (isDay) return dateKey(block.inicio) === dateKey(finalMinute.toISOString()) ? start : `${start} — ${end}`;
    return `${formatMadrid(block.inicio, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} — ${formatMadrid(block.fin, { hour: "2-digit", minute: "2-digit" })}`;
  };
  const create = async () => {
    setBusy(true); setError(null);
    try { await onCreate({ inicioFecha, inicioHora: fullDay ? "00:00" : inicioHora, finFecha: fullDay ? nextDay(finFecha) : finFecha, finHora: fullDay ? "00:00" : finHora, motivo }); setMotivo(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "No se ha podido bloquear la fecha."); }
    finally { setBusy(false); }
  };
  return <div style={{ display: "grid", gap: 13 }}>
    <div style={blockMode}><button type="button" onClick={() => setFullDay(true)} style={{ ...blockModeButton, ...(fullDay ? blockModeActive : {}) }}>Día completo</button><button type="button" onClick={() => setFullDay(false)} style={{ ...blockModeButton, ...(!fullDay ? blockModeActive : {}) }}>Franja horaria</button></div>
    <div style={blockControls}><label style={label}>DESDE<input type="date" value={inicioFecha} onChange={(event) => { setInicioFecha(event.target.value); if (finFecha < event.target.value) setFinFecha(event.target.value); }} style={input} /></label>{!fullDay && <label style={label}>HORA<input type="time" value={inicioHora} onChange={(event) => setInicioHora(event.target.value)} style={input} /></label>}<label style={label}>HASTA<input type="date" min={inicioFecha} value={finFecha} onChange={(event) => setFinFecha(event.target.value)} style={input} /></label>{!fullDay && <label style={label}>HORA<input type="time" value={finHora} onChange={(event) => setFinHora(event.target.value)} style={input} /></label>}<label style={{ ...label, minWidth: 0 }}>MOTIVO<input value={motivo} maxLength={160} onChange={(event) => setMotivo(event.target.value)} placeholder="Vacaciones, viaje…" style={input} /></label><button type="button" disabled={busy} onClick={() => void create()} style={{ ...primary, alignSelf: "end", opacity: busy ? .7 : 1 }}>{busy ? "Bloqueando…" : "Bloquear"}</button></div>
    {error && <p style={{ ...muted, color: "#ef9188" }}>{error}</p>}
    {blocks.length > 0 && <div style={blockList}>{blocks.map((block) => <div key={block.id} style={blockRow}><span style={blockDate}>{blockLabel(block)}</span><span style={blockReason}>{block.motivo || "No disponible"}</span><button type="button" onClick={() => void onDelete(block.id)} style={blockDelete} aria-label={`Eliminar bloqueo ${blockLabel(block)}`}>×</button></div>)}</div>}
  </div>;
}

function ServiceOverview({ service, reservations, onEdit, onToggle, onDelete }: { service: MentoringService; reservations: Reservation[]; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  return <div style={{ display: "grid", gap: 22 }}>
    <div style={overviewHeader}><div><p style={eyebrow}>{service.activo ? "Disponible para reservar" : "Pausado"}</p><h2 style={sectionTitle}>{service.titulo}</h2><p style={muted}>{service.descripcion || "Sin descripción todavía."}</p></div><div style={headerActions}><a href={`/mentoria/${service.slug}`} target="_blank" rel="noreferrer" style={{ ...quiet, textDecoration: "none" }}>Ver página pública</a><button onClick={onToggle} style={quiet}>{service.activo ? "Pausar" : "Activar"}</button><button onClick={onEdit} style={primary}>Editar servicio</button></div></div>
    <div style={facts}><div><small style={eyebrow}>Duración</small><strong>{service.duracion_minutos} min</strong></div><div><small style={eyebrow}>Acceso</small><strong>{service.acceso === "alumnos" ? "Solo alumnos" : "Abierto"}</strong></div><div><small style={eyebrow}>Posición pública</small><strong>{service.orden}</strong></div></div>
    <div style={reservationsBox}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}><p style={eyebrow}>Próximas reservas</p><button onClick={onDelete} style={{ ...quiet, color: "#ef9188" }}>Eliminar servicio</button></div>{reservations.length === 0 ? <p style={{ ...muted, marginTop: 9 }}>Aún no hay reservas para este servicio.</p> : <div style={{ display: "grid", gap: 8, marginTop: 11 }}>{reservations.slice(0, 8).map((reservation) => <div key={reservation.id} style={bookingRow}><div><strong style={{ color: "#fff" }}>{reservation.nombre}</strong><span style={muted}>{reservation.email}</span></div><strong style={{ color: "#e1bd52", fontSize: 13 }}>{formatMadrid(reservation.fecha_inicio, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong></div>)}</div>}</div>
  </div>;
}

const page: React.CSSProperties = { maxWidth: 1240, margin: "0 auto", padding: "44px 30px 80px" };
const top: React.CSSProperties = { display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, marginBottom: 28 };
const eyebrow: React.CSSProperties = { margin: 0, color: "#d5b254", fontSize: 11, fontWeight: 800, letterSpacing: 1.15, textTransform: "uppercase" };
const title: React.CSSProperties = { margin: "7px 0", color: "#fff", fontSize: "clamp(30px, 4vw, 48px)", letterSpacing: "-.04em" };
const intro: React.CSSProperties = { margin: 0, color: "#9fa2aa", maxWidth: 720, lineHeight: 1.55 };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 18, alignItems: "start" };
const listPanel: React.CSSProperties = { padding: 12, background: "#16191f", border: "1px solid rgba(255,255,255,.1)", borderRadius: 11, display: "flex", alignItems: "stretch", flexWrap: "wrap", gap: 9 };
const mainPanel: React.CSSProperties = { minHeight: 510, padding: 28, background: "#16191f", border: "1px solid rgba(213,178,84,.35)", borderRadius: 11 };
const panelHeader: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, minWidth: 150, padding: "8px 9px" };
const smallHelp: React.CSSProperties = { margin: "4px 0 0", color: "#85817a", fontSize: 11 };
const count: React.CSSProperties = { color: "#d5b254", fontSize: 12, fontWeight: 800, border: "1px solid rgba(213,178,84,.4)", borderRadius: 99, padding: "5px 8px" };
const serviceCard: React.CSSProperties = { flex: "1 1 310px", minWidth: 0, borderWidth: 1, borderStyle: "solid", borderRadius: 9, display: "flex", alignItems: "center", overflow: "hidden" };
const serviceSelect: React.CSSProperties = { minWidth: 0, flex: 1, cursor: "pointer", padding: "11px 12px", textAlign: "left", display: "flex", alignItems: "flex-start", gap: 9, border: 0, background: "transparent", font: "inherit" };
const serviceNumber: React.CSSProperties = { color: "#d5b254", fontSize: 11, fontWeight: 800, paddingTop: 2 };
const serviceName: React.CSSProperties = { color: "#fff", display: "block", fontSize: 14, lineHeight: 1.3, marginBottom: 4 };
const serviceMeta: React.CSSProperties = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
const statusTag: React.CSSProperties = { padding: "2px 6px", borderWidth: 1, borderStyle: "solid", borderRadius: 99, fontSize: 9, fontWeight: 800, letterSpacing: 0.45, textTransform: "uppercase" };
const orderActions: React.CSSProperties = { display: "flex", gap: 5, padding: "0 11px 0 0" };
const iconButton: React.CSSProperties = { width: 30, height: 27, border: "1px solid #454039", borderRadius: 5, background: "transparent", color: "#e4c35f", fontSize: 16, fontWeight: 800, cursor: "pointer" };
const primary: React.CSSProperties = { border: "1px solid #d5b254", borderRadius: 6, background: "#d5b254", color: "#171717", padding: "10px 14px", font: "inherit", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const quiet: React.CSSProperties = { border: "1px solid #3a3d43", borderRadius: 6, background: "transparent", color: "#c8c2b7", padding: "9px 12px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const sectionTitle: React.CSSProperties = { margin: "6px 0", color: "#fff", fontSize: 25, letterSpacing: "-.025em" };
const muted: React.CSSProperties = { margin: 0, color: "#a7a39b", fontSize: 13, lineHeight: 1.5 };
const noticeStyle: React.CSSProperties = { margin: "-10px 0 16px", fontSize: 13, fontWeight: 700 };
const formHeader: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 };
const headerActions: React.CSSProperties = { display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, flexWrap: "wrap" };
const sectionBox: React.CSSProperties = { display: "grid", gap: 16, padding: 18, border: "1px solid rgba(255,255,255,.09)", borderRadius: 9, background: "#181a20" };
const formSectionHeading: React.CSSProperties = { display: "flex", alignItems: "flex-start", gap: 10, paddingBottom: 13, borderBottom: "1px solid rgba(255,255,255,.08)" };
const formSectionNumber: React.CSSProperties = { width: 26, height: 26, display: "grid", placeItems: "center", flex: "0 0 auto", borderRadius: "50%", color: "#d5b254", border: "1px solid rgba(213,178,84,.45)", fontSize: 10, fontWeight: 800 };
const presentationHint: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, padding: "11px 13px", border: "1px solid rgba(213,178,84,.28)", borderRadius: 8, color: "#c9c3b8", background: "rgba(213,178,84,.06)", fontSize: 12 };
const presentationBox: React.CSSProperties = { display: "grid", gap: 14 };
const presentationHeader: React.CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 };
const presentationGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(200px, .55fr) minmax(0, 1fr)", gap: 16, alignItems: "start" };
const presentationImage: React.CSSProperties = { width: "100%", aspectRatio: "3 / 2", objectFit: "cover", borderRadius: 7, display: "block", border: "1px solid rgba(255,255,255,.1)" };
const imageEmpty: React.CSSProperties = { width: "100%", aspectRatio: "3 / 2", display: "grid", placeItems: "center", borderRadius: 7, background: "#101114", color: "#aaa69e", border: "1px solid rgba(255,255,255,.1)", fontSize: 12 };
const uploadLabel: React.CSSProperties = { padding: "10px 13px", borderRadius: 6, background: "#d5b254", color: "#171717", fontSize: 13, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" };
const formGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 150px 185px", gap: 12 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#a7a39b", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { boxSizing: "border-box", width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#f4efe5", padding: "11px 12px", font: "inherit", fontSize: 14, outline: "none" };
const paymentStrip: React.CSSProperties = { display: "flex", alignItems: "end", gap: 12, flexWrap: "wrap", padding: "13px 14px", borderRadius: 8, background: "#101114", border: "1px solid rgba(255,255,255,.09)" };
const accessInline: React.CSSProperties = { display: "flex", alignItems: "center", gap: 11, minHeight: 42, flexWrap: "wrap" };
const blockControls: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 9, alignItems: "end" };
const blockMode: React.CSSProperties = { display: "flex", gap: 2, width: "fit-content", padding: 3, borderRadius: 7, background: "#101114", border: "1px solid rgba(255,255,255,.09)" };
const blockModeButton: React.CSSProperties = { border: 0, borderRadius: 5, background: "transparent", color: "#aaa69e", padding: "7px 10px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const blockModeActive: React.CSSProperties = { background: "rgba(213,178,84,.16)", color: "#e4c35f" };
const blockList: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 7 };
const blockRow: React.CSSProperties = { display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto", alignItems: "center", gap: 9, padding: "9px 10px", border: "1px solid rgba(255,255,255,.09)", borderRadius: 7, background: "#101114", color: "#d8d3c8", fontSize: 12 };
const blockDate: React.CSSProperties = { color: "#e4c35f", fontWeight: 800, whiteSpace: "nowrap" };
const blockReason: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const blockDelete: React.CSSProperties = { border: 0, background: "transparent", color: "#8f8b84", font: "inherit", fontSize: 20, lineHeight: 1, cursor: "pointer", padding: "2px 4px" };
const radio: React.CSSProperties = { color: "#ebe7de", fontSize: 13, display: "flex", alignItems: "center", gap: 7 };
const windowsGrid: React.CSSProperties = { display: "grid", gap: 7 };
const dayRow: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(130px,1fr) 115px 15px 115px", alignItems: "center", gap: 8, padding: "9px 10px", border: "1px solid rgba(255,255,255,.09)", borderRadius: 7, background: "#181a20" };
const dayLabel: React.CSSProperties = { display: "flex", alignItems: "center", gap: 9, color: "#f3eee4", fontSize: 13, fontWeight: 700 };
const timeInput: React.CSSProperties = { background: "#101114", color: "#f3eee4", border: "1px solid #383b40", borderRadius: 5, padding: "7px", font: "inherit", fontSize: 13 };
const overviewHeader: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start" };
const facts: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 };
const reservationsBox: React.CSSProperties = { display: "grid", gap: 4, paddingTop: 4 };
const bookingRow: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 14, padding: "12px", background: "#181a20", border: "1px solid rgba(255,255,255,.1)", borderRadius: 7 };
const empty: React.CSSProperties = { minHeight: 380, display: "grid", alignContent: "center", justifyItems: "start", gap: 13, maxWidth: 450 };
