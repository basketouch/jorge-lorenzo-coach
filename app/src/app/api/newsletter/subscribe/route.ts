import { verifyLead } from "@/lib/verify-lead";
import { createAdminClient } from "@/lib/supabase-admin";
import { NEWSLETTER_CONSENT_VERSION } from "@/lib/marketing-consent";
import { NextResponse } from "next/server";
import { normalizePhone, sendWhatsappConsentToHub } from "@/lib/whatsapp-consent";

/** Identificador histórico de la lista de la newsletter (era la lista 15 de Brevo). Se conserva en source_list_ids para no romper la audiencia. */
const BREVO_NEWSLETTER_LIST_ID = 15;

const ALLOWED_ORIGINS =
  process.env.NODE_ENV === "production"
    ? ["https://www.jorgelorenzo.coach", "https://jorgelorenzo.coach"]
    : ["https://www.jorgelorenzo.coach", "https://jorgelorenzo.coach", "http://localhost:3000"];
const MIN_SUBMIT_MS = 2500; // por debajo de esto, es un bot rellenando el formulario al vuelo

const HUB_NEWSLETTER_LIST = "newsletter-jorge-lorenzo";

/**
 * Registra el alta en Basketouch Hub (contacto, lista y consentimiento versionado). No bloquea la
 * suscripción: la persona ya está guardada en nuestra base y el envío sigue leyendo de ahí. Devuelve
 * null si salió bien o el motivo del fallo.
 */
async function sendSubscriptionToHub(input: { email: string; firstName: string; attribution: Record<string, string> }): Promise<string | null> {
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!endpoint || !secret) return "sin conexión configurada con el Hub";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach",
        event_type: "contact_upsert",
        event_id: crypto.randomUUID(),
        email: input.email,
        first_name: input.firstName,
        source: "jorgelorenzo.coach/newsletter",
        lifecycle: "lead",
        email_marketing_consent: true,
        consent_text_version: NEWSLETTER_CONSENT_VERSION,
        preferred_language: "es",
        payload: { ...input.attribution, contact_list: HUB_NEWSLETTER_LIST, asset: "newsletter" },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? null : `${response.status} ${(await response.text()).slice(0, 300)}`;
  } catch (error) {
    return error instanceof Error ? error.message : "error de red con el Hub";
  }
}

function normalizedText(value: unknown, maximumLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maximumLength) : "";
}

function requestLooksLegit(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) return ALLOWED_ORIGINS.includes(origin);

  // Fallback para peticiones same-origin que no envían Origin: exigimos al menos un Referer propio.
  const referer = request.headers.get("referer") ?? "";
  return ALLOWED_ORIGINS.some((allowed) => referer.startsWith(allowed));
}

export async function POST(request: Request) {
  let payload: Record<string, unknown>;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  }

  // Bots que atacan el endpoint directamente (sin cargar la página) o sin JS real.
  if (!requestLooksLegit(request)) {
    return NextResponse.json({ ok: true });
  }

  // Campo trampa: respondemos como si la suscripción hubiera funcionado sin guardar nada.
  if (normalizedText(payload.website, 200)) {
    return NextResponse.json({ ok: true });
  }

  // Envíos demasiado rápidos tras cargar la página: típico de bots que rellenan y envían el form al instante.
  if (payload.consentVersion !== NEWSLETTER_CONSENT_VERSION) {
    return NextResponse.json({ error: "Recarga la página para ver el formulario actual." }, { status: 400 });
  }
  if (typeof payload.elapsedMs !== "number" || !Number.isFinite(payload.elapsedMs) || payload.elapsedMs < MIN_SUBMIT_MS) {
    return NextResponse.json({ error: "Espera unos segundos y vuelve a intentarlo." }, { status: 429 });
  }

  const firstName = normalizedText(payload.nombre, 120);
  const email = normalizedText(payload.email, 254).toLowerCase();
  const optIn = payload.optIn === true;

  if (!firstName || !/^\S+@\S+\.\S+$/.test(email) || !optIn) {
    return NextResponse.json({ error: "Revisa los datos y acepta los términos para suscribirte." }, { status: 400 });
  }

  const blocked = await verifyLead(request, "newsletter", payload.turnstileToken);
  if (blocked) return blocked;

  const admin = createAdminClient();
  const { data: existing, error: readError } = await admin
    .from("newsletter_subscribers")
    .select("metadata, source_list_ids")
    .eq("email", email)
    .maybeSingle();

  if (readError) {
    return NextResponse.json({ error: "No hemos podido comprobar tu suscripción." }, { status: 500 });
  }
  const existingMetadata = existing?.metadata && typeof existing.metadata === "object"
    ? existing.metadata
    : {};
  const sourceListIds = Array.from(new Set([...(existing?.source_list_ids ?? []), BREVO_NEWSLETTER_LIST_ID]));
  const today = new Date().toISOString().slice(0, 10);

  const { error: subscriberError } = await admin
    .from("newsletter_subscribers")
    .upsert(
      {
        email,
        first_name: firstName,
        status: "active",
        marketing_consent: true,
        consent_at: today,
        consent_source: "jorgelorenzo.coach/newsletter",
        source_list_ids: sourceListIds,
        metadata: {
          ...existingMetadata,
          latest_form_submission_at: new Date().toISOString(),
          latest_form_consent_version: NEWSLETTER_CONSENT_VERSION,
          latest_form_submission_source: "jorgelorenzo.coach/newsletter",
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "email" }
    );

  if (subscriberError) {
    console.error("Error guardando suscriptor de newsletter:", subscriberError);
    return NextResponse.json({ error: "No hemos podido guardar tu suscripción." }, { status: 500 });
  }

  // Alta en el Hub: contacto + lista de la newsletter + consentimiento. No bloquea la suscripción.
  let attribution: Record<string, string> = {};
  try {
    attribution = JSON.parse(decodeURIComponent(request.headers.get("cookie")?.match(/(?:^|;\s*)growth_attribution=([^;]*)/)?.[1] || ""));
  } catch { /* sin atribución */ }
  const hubError = await sendSubscriptionToHub({ email, firstName, attribution });
  if (hubError) console.error("Alta de la newsletter no registrada en el Hub:", hubError);

  // Móvil opcional: se manda a Basketouch Hub junto a la casilla de WhatsApp. No bloquea la
  // suscripción: si falla o el número no es válido, la newsletter sigue adelante.
  const phone = normalizePhone(normalizedText(payload.telefono, 30));
  if (phone) {
    const hub = await sendWhatsappConsentToHub({
      email,
      firstName,
      phone,
      consent: payload.whatsapp === true,
      source: "jorgelorenzo.coach/newsletter",
    });
    if (hub !== "saved") console.error("Móvil de la newsletter no guardado en el Hub:", hub);
  }

  return NextResponse.json({ ok: true, saved: true });
}
