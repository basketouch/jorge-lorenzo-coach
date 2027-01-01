"use client";

import { useState, type FormEvent } from "react";
import { useLeadCheck } from "@/components/LeadCheck";
import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import css from "./material.module.css";

export default function MaterialAEEB() {
  const check = useLeadCheck("preview");
  const [state, setState] = useState<"idle"|"sending"|"done"|"error">("idle");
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
      if (!response.ok || !(await response.json()).ok) throw new Error();
      setState("done");
    } catch {
      check.reset();
      setState("error");
    }
  }

  return <section className={css.material} aria-labelledby="material-aeeb">
    <div>
      <p className={css.label}>CLÍNIC RAIMUNDO SAPORTA · 2 ENE 2027</p>
      <h2 id="material-aeeb">Llévate el material <em>del clínic</em></h2>
      <p>Te enviaré por correo dos recursos del Laboratorio para tu próximo entrenamiento.</p>
      <ul><li>Una sesión real de entrenamiento</li><li>La plantilla de estadística avanzada</li></ul>
    </div>
    {state === "done" ? <div role="status" className={css.panel}>
      <strong>¡Gracias! He recibido tu solicitud.</strong>
      <p>Te enviaré los dos recursos por correo cuando estén listos.</p>
      <a href="#oferta-laboratorio">Ver la oferta del Laboratorio para la AEEB ↓</a>
    </div> : <form className={css.panel} onSubmit={submit} method="post">
      <label>Nombre<input name="nombre" autoComplete="given-name" required maxLength={80} pattern=".*\S.*" /></label>
      <label>Correo electrónico<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label className={css.check}><input name="marketing" type="checkbox" />{MARKETING_CONSENT_TEXT}</label>
      <small>Puedes pedir el material sin marcar la casilla. <a href="/privacidad" target="_blank" rel="noopener noreferrer">Privacidad</a></small>
      {check.widget}
      <button disabled={state === "sending" || check.pending}>{state === "sending" ? "Enviando…" : "Quiero recibir el material gratis"}</button>
      {state === "error" && <p role="alert">No se pudo confirmar la solicitud. Revisa los datos e inténtalo de nuevo.</p>}
    </form>}
  </section>;
}
