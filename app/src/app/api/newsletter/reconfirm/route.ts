import { createAdminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";
import { syncNewsletterConsentToHub } from "@/lib/hub-newsletter-sync";
import { RECONFIRM_TEXT_VERSION } from "@/lib/marketing-consent";

const RECONFIRM_SOURCE = "email_reconfirmacion_2026-12";

export async function POST(request: Request) {
  let token = "";

  try {
    const payload = await request.json();
    if (payload.consentVersion !== RECONFIRM_TEXT_VERSION) {
      return NextResponse.json({ error: "Recarga la página para ver la confirmación actual." }, { status: 400 });
    }
    token = typeof payload.token === "string" ? payload.token.trim() : "";
  } catch {
    return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return NextResponse.json({ error: "Enlace no válido." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: subscriber, error: readError } = await admin
    .from("newsletter_subscribers")
    .select("id, email, first_name, status, marketing_consent, metadata")
    .eq("unsubscribe_token", token)
    .maybeSingle();

  if (readError) {
    console.error("Error leyendo suscriptor para reconfirmar:", readError);
    return NextResponse.json({ error: "No hemos podido procesar la confirmación." }, { status: 500 });
  }
  if (!subscriber) {
    return NextResponse.json({ error: "Enlace no encontrado." }, { status: 404 });
  }

  // Quien se dio de baja o está bloqueado no vuelve a la lista por pulsar un enlace antiguo.
  // Quien quedó "sin confirmar" al cerrar la reconfirmación sí puede confirmar tarde: es un clic
  // suyo, con el texto vigente, y vuelve a estar activo.
  if (subscriber.status !== "active" && subscriber.status !== "unconfirmed") {
    return NextResponse.json({ error: "Esta suscripción está dada de baja." }, { status: 409 });
  }

  const metadata = (subscriber.metadata ?? {}) as Record<string, unknown>;
  // Si ya reconfirmó, no se pisa la fecha original: la respuesta es la misma.
  if (metadata.reconfirmation && subscriber.status === "active") {
    return NextResponse.json({ ok: true, already: true });
  }

  const now = new Date().toISOString();
  // Quien ya tenía consentimiento lo conserva tal cual: la reconfirmación se guarda aparte
  // en metadata y no se tocan consent_at, consent_source ni marketing_consent.
  // Quien no lo tenía (contactos de formularios sin casilla) da aquí su primer consentimiento
  // con este clic: se registra con su fecha y origen.
  const grantsConsent = subscriber.marketing_consent !== true;
  const { error: writeError } = await admin
    .from("newsletter_subscribers")
    .update({
      status: "active",
      ...(grantsConsent
        ? { marketing_consent: true, consent_at: now.slice(0, 10), consent_source: RECONFIRM_SOURCE }
        : {}),
      metadata: {
        ...metadata,
        reconfirmation: {
          confirmed_at: now,
          text_version: RECONFIRM_TEXT_VERSION,
          source: RECONFIRM_SOURCE,
          granted_first_consent: grantsConsent,
        },
      },
      updated_at: now,
    })
    .eq("id", subscriber.id)
    .in("status", ["active", "unconfirmed"]);

  if (writeError) {
    console.error("Error guardando reconfirmación de newsletter:", writeError);
    return NextResponse.json({ error: "No hemos podido procesar la confirmación." }, { status: 500 });
  }

  const hubError = await syncNewsletterConsentToHub({
    email: subscriber.email,
    firstName: subscriber.first_name,
    consent: true,
    source: RECONFIRM_SOURCE,
    textVersion: RECONFIRM_TEXT_VERSION,
  });
  if (hubError) console.error("Reconfirmación de la newsletter no reflejada en el Hub:", hubError);

  return NextResponse.json({ ok: true });
}
