"use client";

import { useState } from "react";

export type OpenRoom = {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  fecha_inicio: string | null;
  duracion_minutos: number | null;
  acceso_previo_minutos: number;
  estado: "programada" | "abierta" | "finalizada" | "cancelada";
  created_at: string;
  updated_at: string;
};

type RoomMode = "abierta" | "programada";
type Draft = { titulo: string; descripcion: string; password: string; tipo: RoomMode; fecha_inicio: string; duracion_minutos: number; acceso_previo_minutos: number };

const newDraft = (): Draft => ({ titulo: "", descripcion: "", password: "", tipo: "abierta", fecha_inicio: "", duracion_minutos: 60, acceso_previo_minutos: 0 });

function localDateTime(iso: string) {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateLabel(iso: string | null) {
  if (!iso) return "Disponible ahora";
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function invitationSchedule(room: OpenRoom) {
  const openedAt = room.fecha_inicio || room.created_at;
  const date = new Date(openedAt);
  const day = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(date);

  if (!room.fecha_inicio) return [`Acceso: disponible ahora`, `Abierta desde: ${day}, ${time}`];

  const details = [`Fecha: ${day}`, `Hora: ${time}`];
  if (room.duracion_minutos) {
    const endsAt = new Date(date.getTime() + room.duracion_minutos * 60_000);
    const endTime = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(endsAt);
    details.push(`Duración: ${room.duracion_minutos} min`, `Finaliza aprox.: ${endTime}`);
  }
  return details;
}

export default function OpenRoomsManager({ initialRooms }: { initialRooms: OpenRoom[] }) {
  const [rooms, setRooms] = useState(initialRooms);
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [created, setCreated] = useState<(OpenRoom & { password: string }) | null>(null);
  const [open, setOpen] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);

  const createRoom = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setCreated(null);
    if (!draft.titulo.trim()) { setNotice("Escribe un nombre para la sala."); return; }
    if (!editingRoomId && draft.password.length < 6) { setNotice("La contraseña debe tener al menos 6 caracteres."); return; }
    if (editingRoomId && draft.password && draft.password.length < 6) { setNotice("La nueva contraseña debe tener al menos 6 caracteres."); return; }
    if (draft.tipo === "programada" && !draft.fecha_inicio) { setNotice("Elige el día y la hora de la sala."); return; }
    setSaving(true);
    const payload = editingRoomId
      ? { titulo: draft.titulo, descripcion: draft.descripcion, fecha_inicio: new Date(draft.fecha_inicio).toISOString(), duracion_minutos: draft.duracion_minutos, acceso_previo_minutos: draft.acceso_previo_minutos, ...(draft.password ? { password: draft.password } : {}) }
      : { ...draft, fecha_inicio: draft.tipo === "programada" ? new Date(draft.fecha_inicio).toISOString() : null };
    const response = await fetch(editingRoomId ? `/api/admin/salas/${editingRoomId}` : "/api/admin/salas", {
      method: editingRoomId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json() as { data?: OpenRoom; error?: string };
    setSaving(false);
    if (!response.ok || !result.data) { setNotice(result.error || `No se ha podido ${editingRoomId ? "actualizar" : "crear"} la sala.`); return; }
    const room = result.data;
    if (editingRoomId) {
      setRooms((current) => current.map((item) => item.id === room.id ? room : item));
      setNotice("Reunión actualizada. El enlace se mantiene igual.");
      setEditingRoomId(null);
    } else {
      setRooms((current) => [room, ...current]);
      setCreated({ ...room, password: draft.password });
    }
    setDraft(newDraft());
  };

  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(message);
    } catch { setNotice("No se ha podido copiar. Selecciona el enlace manualmente."); }
  };

  const closeRoom = async (room: OpenRoom) => {
    if (!window.confirm(`¿Cerrar “${room.titulo}”? Las personas que tengan el enlace ya no podrán entrar.`)) return;
    const response = await fetch(`/api/admin/salas/${room.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ estado: "finalizada" }) });
    const result = await response.json() as { data?: { estado: OpenRoom["estado"] }; error?: string };
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido cerrar la sala."); return; }
    setRooms((current) => current.map((item) => item.id === room.id ? { ...item, estado: result.data!.estado, updated_at: new Date().toISOString() } : item));
  };

  const deleteHistoryRoom = async (room: OpenRoom) => {
    if (!window.confirm(`¿Eliminar “${room.titulo}” del histórico? Esta acción no se puede deshacer.`)) return;
    setDeletingId(room.id);
    const response = await fetch(`/api/admin/salas/${room.id}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    setDeletingId(null);
    if (!response.ok) { setNotice(result.error || "No se ha podido eliminar la sala."); return; }
    setRooms((current) => current.filter((item) => item.id !== room.id));
    setNotice("Sala eliminada del histórico.");
  };

  const editScheduledRoom = (room: OpenRoom) => {
    setEditingRoomId(room.id);
    setCreated(null);
    setOpen(true);
    setDraft({ titulo: room.titulo, descripcion: room.descripcion || "", password: "", tipo: "programada", fecha_inicio: room.fecha_inicio ? localDateTime(room.fecha_inicio) : "", duracion_minutos: room.duracion_minutos || 60, acceso_previo_minutos: room.acceso_previo_minutos });
  };

  const cancelEditing = () => {
    setEditingRoomId(null);
    setDraft(newDraft());
    setNotice(null);
  };

  const deleteScheduledRoom = async (room: OpenRoom) => {
    if (!window.confirm(`¿Eliminar la reunión programada “${room.titulo}”? Esta acción no se puede deshacer.`)) return;
    setDeletingId(room.id);
    const response = await fetch(`/api/admin/salas/${room.id}`, { method: "DELETE" });
    const result = await response.json() as { error?: string };
    setDeletingId(null);
    if (!response.ok) { setNotice(result.error || "No se ha podido eliminar la reunión."); return; }
    setRooms((current) => current.filter((item) => item.id !== room.id));
    if (editingRoomId === room.id) cancelEditing();
    setNotice("Reunión programada eliminada.");
  };

  const activeRooms = rooms.filter((room) => room.estado === "abierta" || room.estado === "programada");
  const historicRooms = rooms.filter((room) => room.estado === "finalizada" || room.estado === "cancelada");
  return <section style={section}>
    <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} style={collapseHeader}>
      <span style={{ textAlign: "left" }}><span style={eyebrow}>Videollamada sin cuenta</span><span style={heading}>Sala por enlace</span><span style={subheading}>Para un directo abierto o una llamada rápida. Creas el pase, compartes enlace y contraseña, y entran sin registrarse.</span></span>
      <span style={{ display: "flex", alignItems: "center", gap: 12 }}><span style={courtPass}><span style={{ color: "#e1bd52" }}>●</span> PASE DE SALA</span><span style={collapseControl}>{open ? "−" : "+"}</span></span>
    </button>

    {open && <><div style={layout}>
      <form onSubmit={createRoom} style={form}>
        {editingRoomId ? <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, paddingBottom: 3, borderBottom: "1px solid rgba(213,178,84,.24)" }}><span style={eyebrow}>Editando reunión programada</span><button type="button" onClick={cancelEditing} style={quietButton}>Cancelar</button></div> : <div style={{ display: "flex", gap: 8, padding: 5, background: "#101114", border: "1px solid #303239", borderRadius: 9, width: "fit-content" }}>
          {(["abierta", "programada"] as RoomMode[]).map((mode) => <button key={mode} type="button" onClick={() => setDraft((current) => ({ ...current, tipo: mode }))} style={{ ...modeButton, background: draft.tipo === mode ? "#d5b254" : "transparent", color: draft.tipo === mode ? "#171717" : "#a7a39b" }}>{mode === "abierta" ? "Abrir ahora" : "Programar"}</button>)}
        </div>}
        <div style={{ display: "grid", gap: 15 }}>
          <label style={label}>NOMBRE DE LA SALA<input required maxLength={120} value={draft.titulo} onChange={(event) => setDraft((current) => ({ ...current, titulo: event.target.value }))} placeholder="Ej. Reunión de equipo" style={input} /></label>
          <label style={label}>{editingRoomId ? "NUEVA CONTRASEÑA (OPCIONAL)" : "CONTRASEÑA QUE COMPARTES"}<input required={!editingRoomId} minLength={editingRoomId ? undefined : 6} maxLength={128} value={draft.password} onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))} placeholder={editingRoomId ? "Déjala vacía para conservar la actual" : "Mínimo 6 caracteres"} style={input} /></label>
          <label style={label}>NOTA OPCIONAL<textarea maxLength={500} value={draft.descripcion} onChange={(event) => setDraft((current) => ({ ...current, descripcion: event.target.value }))} placeholder="Qué se va a trabajar, a quién va dirigida…" style={{ ...input, minHeight: 68, resize: "vertical" }} /></label>
          {draft.tipo === "programada" && <div style={scheduleGrid}>
            <label style={label}>DÍA Y HORA<input type="datetime-local" value={draft.fecha_inicio} onChange={(event) => setDraft((current) => ({ ...current, fecha_inicio: event.target.value }))} style={input} /></label>
            <label style={label}>DURACIÓN<div style={numberWrap}><input type="number" min="15" max="480" value={draft.duracion_minutos} onChange={(event) => setDraft((current) => ({ ...current, duracion_minutos: Number(event.target.value) }))} style={numberInput} /><span>min</span></div></label>
            <label style={label}>ENTRADA PREVIA<div style={numberWrap}><input type="number" min="0" max="180" value={draft.acceso_previo_minutos} onChange={(event) => setDraft((current) => ({ ...current, acceso_previo_minutos: Number(event.target.value) }))} style={numberInput} /><span>min</span></div></label>
          </div>}
        </div>
        {notice && <p role="status" style={{ margin: 0, color: notice.includes("copiado") ? "#65df9b" : "#e8877d", fontSize: 13, fontWeight: 700 }}>{notice}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid rgba(255,255,255,.09)", paddingTop: 18 }}><button disabled={saving} style={{ ...primaryButton, opacity: saving ? .7 : 1 }}>{saving ? "Guardando…" : editingRoomId ? "Guardar cambios" : draft.tipo === "abierta" ? "Crear y abrir sala" : "Crear sala programada"}</button></div>
      </form>

      {created ? <CourtPass room={created} onCopy={copy} /> : <div style={explainer}><p style={eyebrow}>Cómo funciona</p><strong style={{ color: "#fff", fontSize: 20, lineHeight: 1.15 }}>Una alternativa ligera a Zoom.</strong><ol style={steps}><li><span>1</span> Creas la sala en segundos.</li><li><span>2</span> Compartes el enlace y su contraseña.</li><li><span>3</span> Entras como anfitrión y comienza la llamada.</li></ol><p style={{ color: "#a7a39b", fontSize: 13, lineHeight: 1.55 }}>La persona invitada solo escribe su nombre. No verá cursos ni necesitará una cuenta.</p></div>}
    </div>

    <div style={{ borderTop: "1px solid rgba(255,255,255,.1)", marginTop: 26, paddingTop: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 11 }}><p style={eyebrow}>Salas por enlace</p><span style={{ color: "#8a8f9a", fontSize: 12 }}>{activeRooms.length} activas</span></div>
      {activeRooms.length === 0 ? <p style={{ color: "#8a8f9a", fontSize: 14 }}>Aquí aparecerán tus salas abiertas y programadas.</p> : <div style={{ display: "grid", gap: 8 }}>{activeRooms.map((room) => <RoomRow key={room.id} room={room} onCopy={copy} onClose={closeRoom} onEdit={editScheduledRoom} onDelete={deleteScheduledRoom} deleting={deletingId === room.id} />)}</div>}
    </div>
    <div style={{ borderTop: "1px solid rgba(255,255,255,.1)", marginTop: 26, paddingTop: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 11 }}><div><p style={eyebrow}>Histórico</p><p style={{ marginTop: 3, color: "#8a8f9a", fontSize: 13 }}>Actas de salas cerradas: quedan guardadas para que sepas qué ocurrió y cuándo.</p></div><span style={{ color: "#8a8f9a", fontSize: 12 }}>{historicRooms.length} archivadas</span></div>
      {historicRooms.length === 0 ? <p style={{ color: "#8a8f9a", fontSize: 14 }}>Todavía no has cerrado ninguna sala.</p> : <div style={{ display: "grid", gap: 8 }}>{historicRooms.map((room) => <HistoryRow key={room.id} room={room} onDelete={deleteHistoryRoom} deleting={deletingId === room.id} />)}</div>}
    </div></>}
  </section>;
}

function CourtPass({ room, onCopy }: { room: OpenRoom & { password: string }; onCopy: (text: string, message: string) => void }) {
  const link = typeof window === "undefined" ? `/sala/${room.slug}` : `${window.location.origin}/sala/${room.slug}`;
  const schedule = invitationSchedule(room);
  const invitation = [`Sala: ${room.titulo}`, ...schedule, `Enlace: ${link}`, `Contraseña: ${room.password}`].join("\n");
  return <aside style={pass}>
    <p style={eyebrow}>Pase de sala listo</p>
    <h4 style={{ margin: "7px 0 19px", color: "#fff", fontSize: 22, lineHeight: 1.1 }}>{room.titulo}</h4>
    <p style={{ margin: "-6px 0 17px", color: "#c8c2b7", fontSize: 13, lineHeight: 1.55 }}>{schedule.map((detail) => <span key={detail} style={{ display: "block" }}>{detail}</span>)}</p>
    <div style={passLine}><span>ENLACE DE ACCESO</span><strong style={{ color: "#f7f3ea", fontSize: 14 }}>Listo para compartir</strong><div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}><button type="button" onClick={() => void onCopy(invitation, "Invitación completa copiada.")} style={copyButton}>Copiar invitación</button><button type="button" onClick={() => void onCopy(link, "Enlace copiado.")} style={{ ...copyButton, color: "#b9b4aa", borderColor: "rgba(255,255,255,.2)" }}>Solo enlace</button></div></div>
    <div style={passLine}><span>CONTRASEÑA</span><code>{room.password}</code><button type="button" onClick={() => void onCopy(room.password, "Contraseña copiada.")} style={copyButton}>Copiar contraseña</button></div>
    <p style={{ color: "#b9b4aa", fontSize: 12, lineHeight: 1.5, margin: "17px 0 0" }}>La contraseña solo se muestra ahora. Guárdala antes de salir de esta pantalla.</p>
    <a href={`/sala-anfitrion/${room.id}`} style={hostButton}>Entrar como anfitrión →</a>
  </aside>;
}

function RoomRow({ room, onCopy, onClose, onEdit, onDelete, deleting }: { room: OpenRoom; onCopy: (text: string, message: string) => void; onClose: (room: OpenRoom) => void; onEdit: (room: OpenRoom) => void; onDelete: (room: OpenRoom) => void; deleting: boolean }) {
  const link = typeof window === "undefined" ? `/sala/${room.slug}` : `${window.location.origin}/sala/${room.slug}`;
  const scheduled = room.estado === "programada";
  return <article style={roomRow}><div style={marker}>{scheduled ? "◷" : "↗"}</div><div style={{ minWidth: 0 }}><div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><strong style={{ color: "#fff" }}>{room.titulo}</strong><span style={{ color: scheduled ? "#e1bd52" : "#65df9b", fontSize: 10, fontWeight: 800, letterSpacing: .8 }}>{scheduled ? "● PROGRAMADA" : "● ABIERTA"}</span></div><p style={{ marginTop: 2, color: "#8a8f9a", fontSize: 12 }}>{dateLabel(room.fecha_inicio)}{room.duracion_minutos ? ` · ${room.duracion_minutos} min` : ""}</p></div><div style={{ display: "flex", gap: 7, flexWrap: "wrap", justifyContent: "flex-end" }}><button onClick={() => void onCopy(link, "Enlace copiado.")} style={quietButton}>Copiar enlace</button>{scheduled && <button onClick={() => onEdit(room)} style={{ ...quietButton, color: "#e1bd52", borderColor: "rgba(213,178,84,.48)" }}>Editar</button>}<a href={`/sala-anfitrion/${room.id}`} style={{ ...quietButton, textDecoration: "none", color: "#e1bd52", borderColor: "rgba(213,178,84,.48)" }}>Anfitrión</a>{scheduled ? <button onClick={() => onDelete(room)} disabled={deleting} style={{ ...quietButton, color: "#df8a82", opacity: deleting ? .65 : 1 }}>{deleting ? "Eliminando…" : "Eliminar"}</button> : <button onClick={() => onClose(room)} style={{ ...quietButton, color: "#df8a82" }}>Cerrar</button>}</div></article>;
}

function HistoryRow({ room, onDelete, deleting }: { room: OpenRoom; onDelete: (room: OpenRoom) => void; deleting: boolean }) {
  const cancelled = room.estado === "cancelada";
  return <article style={{ ...roomRow, opacity: .72 }}><div style={{ ...marker, background: "#282828", color: "#a7a39b" }}>✓</div><div style={{ minWidth: 0 }}><div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><strong style={{ color: "#e8e8e8" }}>{room.titulo}</strong><span style={{ color: cancelled ? "#df8a82" : "#a7a39b", fontSize: 10, fontWeight: 800, letterSpacing: .8 }}>● {cancelled ? "CANCELADA" : "FINALIZADA"}</span></div><p style={{ marginTop: 2, color: "#8a8f9a", fontSize: 12 }}>Cerrada {dateLabel(room.updated_at)}{room.duracion_minutos ? ` · Duración prevista: ${room.duracion_minutos} min` : " · Sala por enlace"}</p></div><div style={{ display: "flex", alignItems: "center", gap: 9 }}><span style={{ color: "#777c85", fontSize: 12, fontWeight: 700 }}>ACTA</span><button type="button" onClick={() => onDelete(room)} disabled={deleting} style={{ ...quietButton, color: "#df8a82", opacity: deleting ? .65 : 1 }}>{deleting ? "Eliminando…" : "Eliminar"}</button></div></article>;
}

const section: React.CSSProperties = { marginBottom: 38, padding: 24, background: "#16191f", border: "1px solid rgba(201,168,76,.35)", borderRadius: 12 };
const collapseHeader: React.CSSProperties = { width: "100%", display: "flex", justifyContent: "space-between", gap: 24, alignItems: "center", margin: "-2px 0 23px", padding: 0, background: "transparent", border: 0, color: "inherit", font: "inherit", cursor: "pointer" };
const eyebrow: React.CSSProperties = { margin: 0, color: "#c9a84c", fontSize: 11, fontWeight: 800, letterSpacing: 1.25, textTransform: "uppercase" };
const heading: React.CSSProperties = { display: "block", color: "#fff", fontSize: 25, letterSpacing: "-.02em", lineHeight: 1.1, margin: "4px 0 6px" };
const subheading: React.CSSProperties = { display: "block", color: "#8a8f9a", maxWidth: 630, fontSize: 14, lineHeight: 1.55 };
const courtPass: React.CSSProperties = { whiteSpace: "nowrap", border: "1px solid rgba(213,178,84,.35)", borderRadius: 99, padding: "7px 10px", color: "#d5b254", fontSize: 10, letterSpacing: 1, fontWeight: 800 };
const collapseControl: React.CSSProperties = { width: 32, height: 32, display: "grid", placeItems: "center", border: "1px solid rgba(213,178,84,.45)", borderRadius: 7, color: "#e1bd52", fontSize: 22, lineHeight: 1 };
const layout: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0, 1.28fr) minmax(250px, .72fr)", gap: 22, alignItems: "start" };
const form: React.CSSProperties = { display: "grid", gap: 19, padding: 20, background: "#1b1d23", border: "1px solid rgba(255,255,255,.08)", borderRadius: 10 };
const modeButton: React.CSSProperties = { padding: "8px 11px", border: 0, borderRadius: 6, font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#8a8f9a", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#e8e8e8", padding: "11px 12px", font: "inherit", fontSize: 14, outline: "none" };
const scheduleGrid: React.CSSProperties = { display: "grid", gridTemplateColumns: "minmax(160px, 1.35fr) minmax(100px,.7fr) minmax(100px,.7fr)", gap: 10 };
const numberWrap: React.CSSProperties = { display: "flex", alignItems: "center", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "#8a8f9a", paddingRight: 10, fontSize: 12 };
const numberInput: React.CSSProperties = { width: "100%", background: "transparent", border: 0, color: "#e8e8e8", padding: "11px 0 11px 12px", font: "inherit", outline: "none" };
const primaryButton: React.CSSProperties = { border: "1px solid #d5b254", borderRadius: 6, background: "#d5b254", color: "#171717", padding: "10px 14px", font: "inherit", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const explainer: React.CSSProperties = { padding: 22, border: "1px solid rgba(213,178,84,.28)", borderRadius: 10, background: "#211f18" };
const steps: React.CSSProperties = { listStyle: "none", display: "grid", gap: 13, margin: "25px 0 20px", color: "#d0ccc2", fontSize: 13 };
const pass: React.CSSProperties = { padding: 22, border: "1px solid rgba(213,178,84,.52)", borderRadius: 10, background: "#231f17" };
const passLine: React.CSSProperties = { display: "grid", gap: 6, padding: "13px 0", borderTop: "1px solid rgba(255,255,255,.1)" };
const copyButton: React.CSSProperties = { width: "fit-content", border: "1px solid rgba(213,178,84,.55)", borderRadius: 5, background: "transparent", color: "#e1bd52", padding: "6px 8px", font: "inherit", fontSize: 11, fontWeight: 800, cursor: "pointer" };
const hostButton: React.CSSProperties = { display: "block", marginTop: 20, padding: "11px 12px", borderRadius: 6, background: "#d5b254", color: "#171717", textDecoration: "none", textAlign: "center", fontSize: 13, fontWeight: 800 };
const roomRow: React.CSSProperties = { display: "grid", gridTemplateColumns: "36px minmax(0, 1fr) auto", alignItems: "center", gap: 12, padding: "13px", border: "1px solid rgba(255,255,255,.1)", borderRadius: 9, background: "#181a20" };
const marker: React.CSSProperties = { width: 34, height: 34, display: "grid", placeItems: "center", borderRadius: "50%", color: "#d5b254", background: "#302919", fontSize: 16, fontWeight: 800 };
const quietButton: React.CSSProperties = { border: "1px solid #3a3d43", borderRadius: 6, background: "transparent", color: "#a7a39b", padding: "7px 9px", font: "inherit", fontSize: 11, fontWeight: 800, cursor: "pointer" };
