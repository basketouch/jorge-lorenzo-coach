"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLeadCheck } from "@/components/LeadCheck";
import { MARKETING_CONSENT_TEXT } from "@/lib/marketing-consent";
import css from "./material.module.css";

export default function MaterialAEEB() {

  const [state, setState] = useState<"idle"|"sending"|"done"|"error">("idle");
  const check = useLeadCheck("preview", state !== "done");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/material-aeeb", {cache:"no-store", signal:controller.signal})
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (data?.registered === true) setState("done"); })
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
      if (!response.ok || !(await response.json()).ok) throw new Error();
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
      <p>El Excel incluye un ejemplo y una hoja en blanco para tu equipo. El PDF del entrenamiento estará disponible más adelante.</p>
    </div>
      <table className={css.example}>
        <caption>Dos jugadores, 400 puntos de valoración cada uno</caption>
        <thead><tr><th scope="col">Valoración ofensiva</th><th scope="col">J2</th><th scope="col">J8</th></tr></thead>
        <tbody>
          <tr><th scope="row">Generar ventaja</th><td>145</td><td><strong>185</strong></td></tr>
          <tr><th scope="row">Toma de decisiones</th><td><strong>180</strong></td><td>105</td></tr>
          <tr><th scope="row">Finalización</th><td>75</td><td>110</td></tr>
        </tbody>
        <tfoot><tr><th scope="row">Total</th><td>400</td><td>400</td></tr></tfoot>
      </table>
    {state === "done" ? <div role="status" className={css.panel}>
      <strong>¡Ya tienes acceso al material!</strong>
      <a className={css.download} href="/api/material-aeeb?archivo=valoracion" download>Descargar valoración ofensiva (.xlsx)</a>
      <p>Estoy terminando el entrenamiento. Cuando esté listo, podrás descargar el PDF aquí. Vuelve desde este navegador durante los próximos 30 días.</p>
      <a href="#oferta-laboratorio">Ver la oferta del Laboratorio para la AEEB ↓</a>
    </div> : <form className={css.panel} onSubmit={submit} method="post">
      <label>Nombre<input name="nombre" autoComplete="given-name" required maxLength={80} pattern=".*\S.*" /></label>
      <label>Correo electrónico<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label className={css.check}><input name="marketing" type="checkbox" />{MARKETING_CONSENT_TEXT}</label>
      <small>Puedes descargar la plantilla sin marcar la casilla. <a href="/privacidad" target="_blank" rel="noopener noreferrer">Privacidad</a></small>
      {check.widget}
      <button disabled={state === "sending" || check.pending}>{state === "sending" ? "Enviando…" : "Acceder a la plantilla gratis"}</button>
      {state === "error" && <p role="alert">No se pudo confirmar la solicitud. Revisa los datos e inténtalo de nuevo.</p>}
    </form>}
  </section>;
}
