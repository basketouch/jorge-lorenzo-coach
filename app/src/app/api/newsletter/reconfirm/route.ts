import { createAdminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

// Versión del texto que ve la persona al reconfirmar (ver ReconfirmClient.tsx).
// Si se cambia el texto de la página, cambiar también esta versión.
const RECONFIRM_TEXT_VERSION = "reconfirmacion-v1";
const RECONFIRM_SOURCE = "email_reconfirmacion_2026-12";

export async function POST(request: Request) {
  let token = "";

  try {
    const payload = await request.json();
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
    .select("id, status, metadata")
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
  if (subscriber.status !== "active") {
    return NextResponse.json({ error: "Esta suscripción está dada de baja." }, { status: 409 });
  }

  const metadata = (subscriber.metadata ?? {}) as Record<string, unknown>;
  // Si ya reconfirmó, no se pisa la fecha original: la respuesta es la misma.
  if (metadata.reconfirmation) {
    return NextResponse.json({ ok: true, already: true });
  }

  const now = new Date().toISOString();
  // La reconfirmación se guarda aparte en metadata: no se tocan consent_at,
  // consent_source ni marketing_consent, que conservan el consentimiento original.
  const { error: writeError } = await admin
    .from("newsletter_subscribers")
    .update({
      metadata: {
        ...metadata,
        reconfirmation: {
          confirmed_at: now,
          text_version: RECONFIRM_TEXT_VERSION,
          source: RECONFIRM_SOURCE,
        },
      },
      updated_at: now,
    })
    .eq("id", subscriber.id)
    .eq("status", "active");

  if (writeError) {
    console.error("Error guardando reconfirmación de newsletter:", writeError);
    return NextResponse.json({ error: "No hemos podido procesar la confirmación." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
