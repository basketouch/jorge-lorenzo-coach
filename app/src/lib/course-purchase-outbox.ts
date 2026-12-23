import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import { reportCourseToHub, type ClientEvent } from "@/lib/hub-client-event";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { correoCoach, parrafo, boton, esc } from "@/lib/email-shell";
import { sendEmail } from "@/lib/send-email";

export async function dispatchCoursePurchase(admin: SupabaseClient, sessionId: string): Promise<boolean> {
  const lease = randomUUID();
  const now = new Date();
  const { data: row, error } = await admin.from("course_purchase_events")
    .update({ lease_token: lease, lease_until: new Date(now.getTime() + 120_000).toISOString() })
    .eq("session_id", sessionId).is("completed_at", null)
    .or("lease_until.is.null,lease_until.lt." + now.toISOString())
    .select("*").maybeSingle();
  if (error) return false;
  if (!row) {
    const { data } = await admin.from("course_purchase_events").select("completed_at").eq("session_id", sessionId).maybeSingle();
    return Boolean(data?.completed_at);
  }
  async function update(values: Record<string, unknown>) {
    const { data, error } = await admin.from("course_purchase_events").update(values)
      .eq("session_id", sessionId).eq("lease_token", lease).select("session_id").maybeSingle();
    if (error || !data) throw new Error("outbox_update");
  }
  let stage = "hub";
  try {
    const payload = row.payload as ClientEvent;
    if (!payload.confirmedCourse?.livemode || payload.stripeSessionId !== sessionId) throw new Error("invalid_payload");
    const status = row.hub_status ?? await reportCourseToHub(payload);
    if (status !== "queued" && status !== "disabled") throw new Error("hub_ack");
    if (!row.hub_status) await update({ hub_status: status });
    if (status === "disabled" && payload.productSlug === SCOUTING_SLUG) {
      // El pago y el evento ya quedaron confirmados; una revisión humana es necesaria, no un reintento Stripe.
      await update({lease_token:null,lease_until:null,last_error:"scouting_welcome_disabled_manual_review"});
      return true;
    }
    // Compatibilidad: un curso aún no migrado a bienvenida Hub conserva el acceso de cuenta nueva.
    // Scouting nunca envía un correo paralelo; su correo lo gestiona exclusivamente el Hub.
    if (status === "disabled" && row.needs_access_email && payload.productSlug !== SCOUTING_SLUG) {
      stage = "legacy_access";
      // El proveedor solo conserva la idempotencia 24h. Si hubo un intento ambiguo anterior,
      // no reenvíes automáticamente fuera de su ventana; queda pendiente de reconciliación manual.
      if (row.fallback_started_at && Date.now() - new Date(row.fallback_started_at).getTime() > 23 * 3600_000) {
        stage = "legacy_access_manual_review";
        throw new Error("fallback_window");
      }
      if (!row.fallback_started_at) await update({ fallback_started_at: now.toISOString() });
      const title = "Tu acceso a " + payload.confirmedCourse.title;
      await sendEmail({
        to: payload.email, toName: payload.firstName || undefined, tipo: "acceso_compra", subject: title,
        idempotencyKey: "acceso-" + sessionId,
        html: correoCoach({ title, motivo: "Confirmación de acceso a tu formación.",
          bodyHtml: parrafo("Hola <strong>" + esc(payload.firstName || "entrenador") + "</strong>,") +
            parrafo("Gracias por tu compra. Tu acceso a <strong>" + esc(payload.confirmedCourse.title) + "</strong> está registrado.") +
            parrafo("Entra con el correo que utilizaste para pagar. Si no tienes contraseña, pulsa «¿Olvidaste tu contraseña?» en la página de acceso.") +
            boton("https://www.jorgelorenzo.coach/login", "Acceder a la formación") }),
      });
    }
    await update({ completed_at: new Date().toISOString(), lease_token: null, lease_until: null, last_error: null,
      payload: { stripeSessionId: sessionId, productSlug: payload.productSlug } });
    return true;
  } catch {
    // Solo se guardan códigos de diagnóstico, nunca respuestas con datos personales.
    await update({ lease_token: null, lease_until: null, last_error: stage,
      next_attempt_at: new Date(Date.now() + 60_000).toISOString() }).catch(() => {});
    console.error("Evento de compra pendiente", stage);
    return false;
  }
}
