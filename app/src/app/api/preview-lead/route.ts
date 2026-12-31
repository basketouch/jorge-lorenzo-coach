import { checkBotId } from "botid/server";
import { NextRequest, NextResponse } from "next/server";
import { MARKETING_CONSENT_VERSION, ORIGEN_HUB, type OrigenCaptacion } from "@/lib/marketing-consent";

/**
 * Alta de un contacto desde los formularios de captación (registro, lección de prueba y lista de espera).
 * Solo se guarda en Basketouch Hub si la persona marcó la casilla de consentimiento de marketing: sin ella
 * no se guarda nada como contacto de marketing y la respuesta es correcta igualmente (el formulario sigue).
 */
export async function POST(req: NextRequest) {
  try {
    const { email, nombre, apellido, origen, consentimiento } = await req.json();

    if (typeof email !== "string" || !email.trim()) {
      return NextResponse.json({ error: "Email requerido" }, { status: 400 });
    }

    if (consentimiento !== true) {
      return NextResponse.json({ ok: true, guardado: false });
    }

    const verdict = await checkBotId();
    if (verdict.isBot) {
      return NextResponse.json({ error: "No se pudo verificar el alta" }, { status: 403 });
    }

    const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
    const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
    if (!endpoint || !secret) {
      console.error("preview-lead: sin conexión configurada con el Hub");
      return NextResponse.json({ error: "Error interno" }, { status: 500 });
    }

    const clave: OrigenCaptacion = origen === "registro" || origen === "leccion" || origen === "espera" ? origen : "espera";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach",
        event_type: "contact_upsert",
        event_id: crypto.randomUUID(),
        email: email.trim().toLowerCase(),
        first_name: typeof nombre === "string" ? nombre.trim() : "",
        last_name: typeof apellido === "string" && apellido.trim() ? apellido.trim() : null,
        source: ORIGEN_HUB[clave],
        lifecycle: "lead",
        email_marketing_consent: true,
        consent_text_version: MARKETING_CONSENT_VERSION,
        preferred_language: "es",
        payload: { asset: clave },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error("preview-lead: el Hub rechazó el alta:", response.status, (await response.text()).slice(0, 300));
      return NextResponse.json({ error: "Error al suscribir" }, { status: 500 });
    }

    return NextResponse.json({ ok: true, guardado: true });
  } catch (e) {
    console.error("preview-lead error:", e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
