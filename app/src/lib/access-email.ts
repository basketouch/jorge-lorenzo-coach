import type { SupabaseClient } from "@supabase/supabase-js";
import { correoCoach, parrafo, boton, esc } from "@/lib/email-shell";

const SENDER = { name: "Jorge Lorenzo Coach", email: "info@jorgelorenzo.coach" };
const SITE_URL = "https://www.jorgelorenzo.coach";

/**
 * Envía a un cliente recién creado el email con el enlace para crear su contraseña y entrar.
 * El enlace de recuperación se genera con Supabase (que no envía nada por sí solo) y se manda por Brevo
 * con una URL de la propia web, para evitar los filtros de Gmail. Lanza un error si algo falla.
 */
export async function sendAccessEmail(admin: SupabaseClient, email: string, nombre?: string) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) throw new Error("Falta BREVO_API_KEY");

  const { data, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: SITE_URL },
  });
  if (error || !data?.properties?.action_link) {
    throw new Error(error?.message ?? "No se pudo generar el enlace de acceso");
  }

  const actionUrl = new URL(data.properties.action_link);
  const token = actionUrl.searchParams.get("token") ?? "";
  const type = actionUrl.searchParams.get("type") ?? "recovery";
  const enlace = `${SITE_URL}/api/ir?token=${encodeURIComponent(token)}&type=${encodeURIComponent(type)}`;

  const nombreMostrado = nombre?.trim() || "entrenador";
  const html = correoCoach({
    title: "Tu acceso a El Laboratorio del Entrenador",
    bodyHtml:
      parrafo(`Hola <strong>${esc(nombreMostrado)}</strong>,`) +
      parrafo("Gracias por tu compra. Ya tienes acceso a <strong>El Laboratorio del Entrenador</strong>. Haz clic en el botón para crear tu contraseña y entrar.") +
      parrafo("El enlace es válido durante 24 horas. Si caduca, entra en la web, pulsa «¿Olvidaste tu contraseña?» y pon este mismo email.") +
      boton(enlace, "Crear contraseña y entrar") +
      '<p style="margin:16px 0 0;font-size:14px;line-height:1.55;color:#52606d">Si no esperabas este email, puedes ignorarlo con seguridad.</p>',
  });

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender: SENDER,
      to: [{ email, name: nombreMostrado }],
      subject: "Tu acceso a El Laboratorio del Entrenador",
      htmlContent: html,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Brevo: ${(err as { message?: string }).message ?? res.status}`);
  }
}
