"use client";

import { useState } from "react";

type Service = { id: string; titulo: string; descripcion: string | null; imagen_url: string | null; imagen_alt: string | null; temas_titulo: string | null; temas: string[] | null; temas_cierre: string | null };

export default function PresentationEditor({ service }: { service: Service }) {
  const [title, setTitle] = useState(service.titulo);
  const [description, setDescription] = useState(service.descripcion || "");
  const [topicsTitle, setTopicsTitle] = useState(service.temas_titulo || "¿Qué podemos trabajar?");
  const [topics, setTopics] = useState((service.temas || []).join("\n"));
  const [closing, setClosing] = useState(service.temas_cierre || "");
  const [imageUrl, setImageUrl] = useState(service.imagen_url);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setNotice(null);
    const response = await fetch(`/api/admin/mentorias/${service.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ titulo: title, descripcion: description, temas_titulo: topicsTitle, temas: topics.split("\n").map((topic) => topic.trim()).filter(Boolean), temas_cierre: closing }) });
    const result = await response.json() as { error?: string };
    setSaving(false); setNotice(response.ok ? "Tarjeta guardada." : result.error || "No se ha podido guardar.");
  };

  const upload = async (file: File | null) => {
    if (!file) return; setSaving(true); setNotice(null);
    const data = new FormData(); data.set("imagen", file);
    const response = await fetch(`/api/admin/mentorias/${service.id}/imagen`, { method: "POST", body: data });
    const result = await response.json() as { data?: Service; error?: string };
    setSaving(false);
    if (!response.ok || !result.data) { setNotice(result.error || "No se ha podido subir la imagen."); return; }
    setImageUrl(result.data.imagen_url); setNotice("Imagen actualizada.");
  };

  return <main style={page}><a href="/admin/mentorias" style={back}>← Mentorías</a><section style={panel}><p style={eyebrow}>Presentación pública</p><h1 style={heading}>Ajusta la tarjeta</h1><p style={intro}>Esta información aparece en la página de mentorías y la imagen también se usa en la reserva de este servicio.</p>{notice && <p style={{ color: notice.includes("actualizada") || notice.includes("guardada") ? "#65df9b" : "#ef9188", fontWeight: 700 }}>{notice}</p>}<form onSubmit={save} style={{ display: "grid", gap: 18 }}><div style={imageBox}>{imageUrl ? <img src={imageUrl} alt="Vista previa del servicio" style={image} /> : <div style={imageEmpty}>Sin imagen</div>}<label style={uploadLabel}>Subir imagen<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void upload(event.target.files?.[0] || null)} hidden /></label><small style={muted}>JPG, PNG o WEBP · máximo 5 MB</small></div><label style={label}>TÍTULO DEL SERVICIO<input required value={title} onChange={(event) => setTitle(event.target.value)} style={input} /></label><label style={label}>TEXTO BREVE<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} style={{ ...input, minHeight: 72, resize: "vertical" }} /></label><div style={rule} /><label style={label}>TÍTULO DE LOS TEMAS<input value={topicsTitle} onChange={(event) => setTopicsTitle(event.target.value)} maxLength={80} style={input} /></label><label style={label}>BULLETS · UNO POR LÍNEA<textarea value={topics} onChange={(event) => setTopics(event.target.value)} maxLength={1120} style={{ ...input, minHeight: 150, resize: "vertical" }} placeholder="Ej. Scouting y preparación de partidos" /></label><label style={label}>FRASE DE CIERRE<input value={closing} onChange={(event) => setClosing(event.target.value)} maxLength={280} style={input} /></label><button disabled={saving} style={{ ...button, opacity: saving ? .6 : 1 }}>{saving ? "Guardando…" : "Guardar tarjeta"}</button></form></section></main>;
}

const page: React.CSSProperties = { maxWidth: 860, margin: "0 auto", padding: "42px 24px 80px", color: "#f4efe5" };
const panel: React.CSSProperties = { display: "grid", gap: 12, padding: 28, border: "1px solid rgba(213,178,84,.35)", borderRadius: 12, background: "#16171d" };
const back: React.CSSProperties = { display: "inline-block", marginBottom: 18, color: "#c8c2b7", textDecoration: "none", fontWeight: 700, fontSize: 13 };
const eyebrow: React.CSSProperties = { margin: 0, color: "#d5b254", fontSize: 11, fontWeight: 800, letterSpacing: 1.15, textTransform: "uppercase" };
const heading: React.CSSProperties = { margin: "3px 0", fontSize: 32, letterSpacing: "-.04em" };
const intro: React.CSSProperties = { margin: 0, color: "#aaa69e", lineHeight: 1.55 };
const label: React.CSSProperties = { display: "grid", gap: 7, color: "#aaa69e", fontSize: 10, fontWeight: 800, letterSpacing: 1.05 };
const input: React.CSSProperties = { boxSizing: "border-box", width: "100%", padding: "11px 12px", border: "1px solid #383b40", borderRadius: 6, background: "#101114", color: "#f4efe5", font: "inherit", fontSize: 14 };
const imageBox: React.CSSProperties = { display: "grid", gridTemplateColumns: "160px auto", alignItems: "center", gap: 14, padding: 14, border: "1px solid rgba(255,255,255,.1)", borderRadius: 9, background: "#101114" };
const image: React.CSSProperties = { width: 160, aspectRatio: "3 / 2", objectFit: "cover", borderRadius: 6 };
const imageEmpty: React.CSSProperties = { width: 160, aspectRatio: "3 / 2", display: "grid", placeItems: "center", borderRadius: 6, background: "#1c1d23", color: "#aaa69e", fontSize: 12 };
const uploadLabel: React.CSSProperties = { justifySelf: "start", padding: "10px 13px", borderRadius: 6, background: "#d5b254", color: "#171717", fontSize: 13, fontWeight: 800, cursor: "pointer" };
const muted: React.CSSProperties = { color: "#aaa69e", fontSize: 12 };
const rule: React.CSSProperties = { height: 1, background: "rgba(255,255,255,.1)", margin: "3px 0" };
const button: React.CSSProperties = { justifySelf: "end", padding: "11px 15px", border: 0, borderRadius: 6, background: "#d5b254", color: "#171717", font: "inherit", fontWeight: 850, cursor: "pointer" };
