"use client";

import { useMemo, useState } from "react";
import OpenRoomsManager, { type OpenRoom } from "./OpenRoomsManager";

export type DirectLesson = { id: number; title: string; moduleTitle: string; courseTitle: string; courseSlug: string };
export type LiveClass = {
  leccion_id: number;
  fecha_inicio: string;
  duracion_minutos: number;
  acceso_previo_minutos: number;
  estado: "programada" | "en_directo" | "finalizada" | "cancelada";
  lesson: DirectLesson;
};

type Draft = { leccion_id: number | null; fecha_inicio: string; duracion_minutos: number; acceso_previo_minutos: number; estado: LiveClass["estado"] };
const emptyDraft = (): Draft => ({ leccion_id: null, fecha_inicio: "", duracion_minutos: 90, acceso_previo_minutos: 15, estado: "programada" });

const statusCopy = {
  programada: { label: "Programada", color: "#e1bd52" },
  en_directo: { label: "En directo", color: "#65df9b" },
  finalizada: { label: "Finalizada", color: "#a7a39b" },
  cancelada: { label: "Cancelada", color: "#e77b72" },
} as const;

function toLocalInput(iso: string) {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateLabel(iso: string) {
  return new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export default function DirectosManager({ lessons, initialClasses, initialOpenRooms, scheduleReady, dailyConfigured }: { lessons: DirectLesson[]; initialClasses: LiveClass[]; initialOpenRooms: OpenRoom[]; scheduleReady: boolean; dailyConfigured: boolean }) {
  const [classes, setClasses] = useState(initialClasses);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [lessonSearch, setLessonSearch] = useState("");
  const [openPicker, setOpenPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showClassForm, setShowClassForm] = useState(true);
  const selectedLesson = lessons.find((lesson) => lesson.id === draft.leccion_id) ?? null;
  const matches = useMemo(() => lessons.filter((lesson) => `${lesson.courseTitle} ${lesson.moduleTitle} ${lesson.title}`.toLocaleLowerCase("es").includes(lessonSearch.toLocaleLowerCase("es"))).slice(0, 8), [lessons, lessonSearch]);
  const upcoming = classes.filter((classroom) => classroom.estado !== "finalizada" && classroom.estado !== "cancelada");
  const archive = classes.filter((classroom) => !upcoming.includes(classroom));

  const reset = () => { setDraft(emptyDraft()); setEditingId(null); setOpenPicker(false); setLessonSearch(""); setNotice(null); };
  const chooseLesson = (lesson: DirectLesson) => { setDraft((current) => ({ ...current, leccion_id: lesson.id })); setOpenPicker(false); setLessonSearch(""); };
  const edit = (classroom: LiveClass) => {
    setEditingId(classroom.leccion_id);
    setDraft({ leccion_id: classroom.leccion_id, fecha_inicio: toLocalInput(classroom.fecha_inicio), duracion_minutos: classroom.duracion_minutos, acceso_previo_minutos: classroom.acceso_previo_minutos, estado: classroom.estado });
    setNotice(null);
    setShowClassForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.leccion_id || !draft.fecha_inicio) { setNotice("Elige una lección y una fecha para continuar."); return; }
    setSaving(true); setNotice(null);
    const url = editingId ? `/api/admin/directos/${editingId}` : "/api/admin/directos";
    const response = await fetch(url, { method: editingId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, fecha_inicio: new Date(draft.fecha_inicio).toISOString() }) });
    const result = await response.json() as { error?: string; data?: Omit<LiveClass, "lesson"> };
    setSaving(false);
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido guardar la clase."); return; }
    const lesson = lessons.find((item) => item.id === draft.leccion_id);
    if (!lesson) return;
    const saved: LiveClass = { ...result.data, lesson } as LiveClass;
    setClasses((current) => [...current.filter((item) => item.leccion_id !== saved.leccion_id), saved].sort((a, b) => new Date(a.fecha_inicio).getTime() - new Date(b.fecha_inicio).getTime()));
    reset();
    setNotice(editingId ? "Clase actualizada." : "Clase programada.");
  };
  const remove = async (classroom: LiveClass) => {
    if (!window.confirm(`¿Quitar el directo de “${classroom.lesson.title}”? La lección seguirá existiendo.`)) return;
    const response = await fetch(`/api/admin/directos/${classroom.leccion_id}`, { method: "DELETE" });
    if (!response.ok) { const data = await response.json() as { error?: string }; setNotice(data.error || "No se ha podido quitar el directo."); return; }
    setClasses((current) => current.filter((item) => item.leccion_id !== classroom.leccion_id));
    if (editingId === classroom.leccion_id) reset();
  };

  return <div style={{ maxWidth: 1180 }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 24, marginBottom: 28 }}>
      <div>
        <p style={eyebrow}>Aula virtual</p>
        <h2 style={{ marginBottom: 8 }}>Clases en directo</h2>
        <p style={{ color: "var(--texto-suave)", maxWidth: 640 }}>Programa una clase dentro de una lección. El aula se abrirá sola para quienes tengan acceso al curso.</p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, color: dailyConfigured ? "#65df9b" : "#e1bd52", fontSize: 13, fontWeight: 800, letterSpacing: 1 }}><span>●</span> {dailyConfigured ? "DAILY CONFIGURADO (PENDIENTE DE PRUEBA)" : "DAILY NO CONFIGURADO"}</div>
    </header>

    {!scheduleReady && <p role="alert" style={{ color: "#e77b72", marginBottom: 20 }}>No se pudo consultar la agenda de clases. Revisa la migración de la base de datos.</p>}
    <OpenRoomsManager initialRooms={initialOpenRooms} />

    <section style={{ padding: 0, marginBottom: 34, background: "var(--card)", border: "1px solid rgba(201,168,76,0.38)", borderRadius: 12, overflow: "visible" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "20px 24px", borderBottom: showClassForm ? "1px solid var(--borde)" : 0 }}>
        <button type="button" onClick={() => setShowClassForm((value) => !value)} aria-expanded={showClassForm} style={collapseHeading}>
          <span><span style={eyebrow}>{editingId ? "Editar directo" : "Nueva convocatoria"}</span><strong style={{ display: "block", color: "var(--blanco)", marginTop: 4 }}>{editingId ? "Ajusta la sesión y guarda los cambios" : "Programa la próxima sesión con calma"}</strong></span>
          <span style={collapseControl}>{showClassForm ? "−" : "+"}</span>
        </button>
        {editingId && <button onClick={reset} style={quietButton}>Cancelar edición</button>}
      </div>
      {showClassForm && <form onSubmit={save} style={{ padding: 24, display: "grid", gap: 20 }}>
        <div style={{ position: "relative" }}>
          <label style={labelStyle}>LECCIÓN A LA QUE PERTENECE</label>
          <button type="button" onClick={() => setOpenPicker((value) => !value)} style={{ ...fieldButton, justifyContent: "space-between" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedLesson ? <><b style={{ color: "var(--blanco)" }}>{selectedLesson.title}</b><span style={{ color: "var(--texto-suave)" }}> · {selectedLesson.courseTitle} / {selectedLesson.moduleTitle}</span></> : "Selecciona una lección"}</span>
            <span style={{ color: "var(--oro)", marginLeft: 14 }}>{openPicker ? "−" : "+"}</span>
          </button>
          {openPicker && <div style={{ position: "absolute", zIndex: 10, top: "calc(100% + 6px)", left: 0, right: 0, background: "#1c1d1d", border: "1px solid rgba(201,168,76,0.5)", borderRadius: 8, padding: 8, boxShadow: "0 18px 42px rgba(0,0,0,.38)" }}>
            <input autoFocus value={lessonSearch} onChange={(event) => setLessonSearch(event.target.value)} placeholder="Busca por curso, módulo o lección" style={inputStyle} />
            <div style={{ maxHeight: 230, overflowY: "auto", marginTop: 6 }}>{matches.map((lesson) => <button key={lesson.id} type="button" onClick={() => chooseLesson(lesson)} style={{ width: "100%", padding: "10px 12px", textAlign: "left", background: "transparent", border: 0, borderRadius: 5, color: "var(--texto)", cursor: "pointer" }}><strong style={{ display: "block", fontSize: 14 }}>{lesson.title}</strong><span style={{ color: "var(--texto-suave)", fontSize: 12 }}>{lesson.courseTitle} · {lesson.moduleTitle}</span></button>)}</div>
          </div>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 1.35fr) minmax(125px, .7fr) minmax(125px, .7fr)", gap: 12 }}>
          <div><label style={labelStyle}>DÍA Y HORA (hora local de tu dispositivo)</label><input type="datetime-local" value={draft.fecha_inicio} onChange={(event) => setDraft((current) => ({ ...current, fecha_inicio: event.target.value }))} style={inputStyle} /></div>
          <div><label style={labelStyle}>DURACIÓN</label><div style={inputWrap}><input type="number" min="15" max="480" value={draft.duracion_minutos} onChange={(event) => setDraft((current) => ({ ...current, duracion_minutos: Number(event.target.value) }))} style={numberInputStyle} /><span>min</span></div></div>
          <div><label style={labelStyle}>ENTRADA PREVIA</label><div style={inputWrap}><input type="number" min="0" max="180" value={draft.acceso_previo_minutos} onChange={(event) => setDraft((current) => ({ ...current, acceso_previo_minutos: Number(event.target.value) }))} style={numberInputStyle} /><span>min</span></div></div>
        </div>
        <div><label style={labelStyle}>ESTADO</label><div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{(Object.keys(statusCopy) as LiveClass["estado"][]).map((status) => <button type="button" key={status} onClick={() => setDraft((current) => ({ ...current, estado: status }))} style={{ ...statusButton, color: draft.estado === status ? "#171717" : statusCopy[status].color, borderColor: draft.estado === status ? statusCopy[status].color : "var(--borde)", background: draft.estado === status ? statusCopy[status].color : "transparent" }}>{statusCopy[status].label}</button>)}</div></div>
        {notice && <p role="status" style={{ color: notice.includes("actualizada") || notice.includes("programada") ? "#65df9b" : "#e77b72", fontSize: 13, fontWeight: 700 }}>{notice}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, borderTop: "1px solid var(--borde)", paddingTop: 18 }}><button type="submit" disabled={saving || !scheduleReady} style={{ ...primaryButton, opacity: saving ? .6 : 1 }}>{saving ? "Guardando…" : editingId ? "Guardar cambios" : "Programar clase"}</button></div>
      </form>}
    </section>

    <section style={{ padding: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14 }}><div><p style={eyebrow}>Próximas sesiones</p><h3 style={{ color: "var(--blanco)", fontSize: 22, marginTop: 2 }}>La pista de salida</h3></div><span style={{ color: "var(--texto-suave)", fontSize: 13 }}>{upcoming.length} previstas</span></div>
      {upcoming.length === 0 ? <EmptyState /> : <div style={{ display: "grid", gap: 10 }}>{upcoming.map((classroom) => <ClassRow key={classroom.leccion_id} classroom={classroom} onEdit={edit} onDelete={remove} />)}</div>}
    </section>
    {archive.length > 0 && <section style={{ padding: 0, marginTop: 34 }}><p style={eyebrow}>Archivo</p><div style={{ display: "grid", gap: 8, marginTop: 10 }}>{archive.map((classroom) => <ClassRow key={classroom.leccion_id} classroom={classroom} onEdit={edit} onDelete={remove} dim />)}</div></section>}
  </div>;
}

function ClassRow({ classroom, onEdit, onDelete, dim = false }: { classroom: LiveClass; onEdit: (classroom: LiveClass) => void; onDelete: (classroom: LiveClass) => void; dim?: boolean }) {
  const date = new Date(classroom.fecha_inicio);
  return <article style={{ display: "grid", gridTemplateColumns: "70px minmax(0, 1fr) auto", alignItems: "stretch", background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, overflow: "hidden", opacity: dim ? .7 : 1 }}>
    <div style={{ display: "grid", placeItems: "center", alignContent: "center", gap: 1, padding: 12, background: "#28241b", borderRight: "1px solid rgba(201,168,76,.22)", color: "var(--oro)" }}><strong style={{ fontSize: 25, lineHeight: 1 }}>{date.getDate()}</strong><span style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1 }}>{new Intl.DateTimeFormat("es-ES", { month: "short" }).format(date).replace(".", "").toUpperCase()}</span></div>
    <div style={{ minWidth: 0, padding: "14px 18px" }}><div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 9, marginBottom: 4 }}><strong style={{ color: "var(--blanco)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{classroom.lesson.title}</strong><span style={{ fontSize: 11, color: statusCopy[classroom.estado].color, fontWeight: 800, letterSpacing: .7, textTransform: "uppercase" }}>● {statusCopy[classroom.estado].label}</span></div><p style={{ color: "var(--texto-suave)", fontSize: 13 }}>{classroom.lesson.courseTitle} · {classroom.lesson.moduleTitle} <span style={{ margin: "0 5px" }}>—</span> {dateLabel(classroom.fecha_inicio)} <span style={{ margin: "0 5px" }}>·</span> {classroom.duracion_minutos} min <span style={{ margin: "0 5px" }}>·</span> acceso {classroom.acceso_previo_minutos} min antes</p></div>
    <div style={{ display: "flex", gap: 8, alignItems: "center", padding: 12 }}>
      <a href={`/aula/${classroom.leccion_id}`} style={{ ...openClassButton, textDecoration: "none" }}>Abrir aula</a>
      <button onClick={() => onEdit(classroom)} style={quietButton}>Editar</button>
      <button onClick={() => onDelete(classroom)} aria-label={`Quitar directo ${classroom.lesson.title}`} style={{ ...quietButton, color: "#df8a82" }}>Quitar</button>
    </div>
  </article>;
}

function EmptyState() { return <div style={{ border: "1px dashed rgba(201,168,76,.32)", borderRadius: 10, padding: "34px 24px", background: "rgba(201,168,76,.035)" }}><p style={{ color: "var(--blanco)", fontWeight: 700, marginBottom: 4 }}>No hay ningún directo previsto.</p><p style={{ color: "var(--texto-suave)", fontSize: 14 }}>Elige una lección arriba, marca su fecha y la clase aparecerá aquí.</p></div>; }

const eyebrow: React.CSSProperties = { margin: 0, color: "var(--oro)", fontSize: 11, fontWeight: 800, letterSpacing: 1.35, textTransform: "uppercase" };
const labelStyle: React.CSSProperties = { display: "block", marginBottom: 7, color: "var(--texto-suave)", fontSize: 10, fontWeight: 800, letterSpacing: 1.1 };
const inputStyle: React.CSSProperties = { width: "100%", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "var(--texto)", padding: "11px 12px", font: "inherit", fontSize: 14, outline: "none" };
const numberInputStyle: React.CSSProperties = { width: "100%", background: "transparent", border: 0, color: "var(--texto)", padding: "11px 0 11px 12px", font: "inherit", fontSize: 14, outline: "none" };
const inputWrap: React.CSSProperties = { display: "flex", alignItems: "center", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "var(--texto-suave)", fontSize: 12, paddingRight: 12 };
const fieldButton: React.CSSProperties = { width: "100%", display: "flex", alignItems: "center", background: "#101114", border: "1px solid #383b40", borderRadius: 6, color: "var(--texto)", padding: "11px 12px", font: "inherit", fontSize: 14, textAlign: "left", cursor: "pointer" };
const primaryButton: React.CSSProperties = { border: "1px solid var(--oro)", borderRadius: 6, background: "var(--oro)", color: "#151515", padding: "10px 15px", font: "inherit", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const quietButton: React.CSSProperties = { border: "1px solid var(--borde)", borderRadius: 6, background: "transparent", color: "var(--texto-suave)", padding: "8px 10px", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" };
const openClassButton: React.CSSProperties = { border: "1px solid var(--oro)", borderRadius: 6, background: "#3d3420", color: "var(--oro-claro)", padding: "8px 10px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const statusButton: React.CSSProperties = { border: "1px solid", borderRadius: 999, background: "transparent", padding: "7px 11px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" };
const collapseHeading: React.CSSProperties = { width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: 0, background: "transparent", border: 0, textAlign: "left", font: "inherit", cursor: "pointer" };
const collapseControl: React.CSSProperties = { width: 32, height: 32, display: "grid", placeItems: "center", border: "1px solid rgba(201,168,76,.48)", borderRadius: 7, color: "var(--oro)", fontSize: 22, lineHeight: 1, flex: "0 0 auto" };
