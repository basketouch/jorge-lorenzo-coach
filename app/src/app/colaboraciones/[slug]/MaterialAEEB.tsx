"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLeadCheck } from "@/components/LeadCheck";
import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import css from "./material.module.css";

export default function MaterialAEEB() {

  const [videos, setVideos] = useState<{title:string; url:string}[]>([]);
  const [state, setState] = useState<"idle"|"sending"|"done"|"error">("idle");
  const check = useLeadCheck("preview", state !== "done");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/material-aeeb", {cache:"no-store", signal:controller.signal})
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (data?.registered === true) { setVideos(data.videos ?? []); setState("done"); } })
      .catch(() => { /* Keep the form available if the status check fails. */ });
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "sending" || check.pending) return;
    const data = new FormData(event.currentTarget);
    setState("sending");
    try {
      const response = await fetch("/api/material-aeeb", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({nombre:data.get("nombre"),email:data.get("email"),
          consentimiento:data.has("marketing"), turnstileToken:check.token}),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error();
      setVideos(result.videos ?? []);
      setState("done");
    } catch {
      check.reset();
      setState("error");
    }
  }

  return <section className={css.material} aria-labelledby="material-aeeb">
    <div className={css.intro}>
      <p className={css.label}>CLÍNIC RAIMUNDO SAPORTA · 2 ENE 2027</p>
      <h2 id="material-aeeb">Llévate el material <em>del clínic</em></h2>
      <p>Vuelve a ver los tres vídeos del clínic con explicaciones y cámara lenta. Descarga la hoja de entreno y la plantilla de valoración ofensiva en Excel para adaptarlas a tu equipo.</p>
    </div>
    {state === "done" ? <div role="status" className={css.panel}>
      {videos.length > 0 && <strong>Vídeos del clínic · YouTube</strong>}
      {videos.map(({title, url}) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">▶ Ver {title} ↗</a>
      ))}
      <strong>Plantillas editables</strong>
      <a className={css.download} href="/api/material-aeeb?archivo=valoracion" download>Descargar valoración ofensiva (.xlsx)</a>
      <a className={css.download} href="/api/material-aeeb?archivo=entreno" download>Descargar hoja de entreno (.xlsx)</a>
      <a href="#oferta-laboratorio">Ver la oferta del Laboratorio para la AEEB ↓</a>
    </div> : <form className={css.panel} onSubmit={submit} method="post">
      <label>Nombre<input name="nombre" autoComplete="given-name" required maxLength={80} pattern=".*\S.*" /></label>
      <label>Correo electrónico<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label className={css.check}><input name="marketing" type="checkbox" />{MARKETING_CONSENT_TEXT}</label>
      <small>Puedes acceder a todo el material sin marcar la casilla. <a href="/privacidad" target="_blank" rel="noopener noreferrer">Privacidad</a></small>
      {check.widget}
      <button disabled={state === "sending" || check.pending}>{state === "sending" ? "Enviando…" : "Acceder gratis a los 3 vídeos y 2 Excel"}</button>
      {state === "error" && <p role="alert">No se pudo confirmar la solicitud. Revisa los datos e inténtalo de nuevo.</p>}
    </form>}
  </section>;
}
