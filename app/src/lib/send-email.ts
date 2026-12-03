import { createAdminClient } from "@/lib/supabase-admin";

/**
 * Único punto de salida de los correos que envía el código de la web (acceso tras compra, acceso manual,
 * emails del panel de admin y avisos internos). Los correos de autenticación (confirmar cuenta y restablecer
 * contraseña) NO pasan por aquí: los envía Supabase por SMTP (ver app/email-templates/supabase-auth).
 *
 * Proveedor: Resend (requiere RESEND_API_KEY, clave de solo envío del dominio jorgelorenzo.coach).
 *
 * Cada envío se anota en la tabla email_envios (ver supabase_email_envios.sql). Si la tabla no existe o la
 * anotación falla, el envío no se ve afectado.
 */

const REMITENTE = { name: "Jorge Lorenzo Coach", email: "info@jorgelorenzo.coach" };

export type TipoEnvio = "acceso_compra" | "acceso_manual" | "email_admin" | "aviso_interno" | "mentoria_confirmacion" | "mentoria_reprogramada" | "mentoria_cancelada" | "mentoria_recordatorio";

export type EnvioEmail = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  tipo: TipoEnvio;
  /** Evita duplicados si la misma petición se reintenta (solo Resend). Ej.: "acceso-<id de sesión de Stripe>". */
  idempotencyKey?: string;
};

type Proveedor = "resend";

async function enviarConResend(envio: EnvioEmail): Promise<string | null> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Falta RESEND_API_KEY");

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (envio.idempotencyKey) headers["Idempotency-Key"] = envio.idempotencyKey;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({
      from: `${REMITENTE.name} <${REMITENTE.email}>`,
      to: [envio.to],
      reply_to: REMITENTE.email,
      subject: envio.subject,
      html: envio.html,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(`Resend: ${err.message ?? res.status}`);
  }
  const cuerpo = (await res.json().catch(() => ({}))) as { id?: string };
  return cuerpo.id ?? null;
}

async function anotarEnvio(
  envio: EnvioEmail,
  proveedor: Proveedor,
  estado: "enviado" | "fallido",
  idProveedor: string | null,
  error: string | null,
) {
  try {
    const { error: dbError } = await createAdminClient().from("email_envios").insert({
      tipo: envio.tipo,
      proveedor,
      destinatario: envio.to,
      asunto: envio.subject,
      estado,
      id_proveedor: idProveedor,
      error,
    });
    if (dbError) console.error("[send-email] no se pudo anotar el envío:", dbError.message);
  } catch (e) {
    console.error("[send-email] no se pudo anotar el envío:", e);
  }
}

/** Envía un correo y lo anota. Lanza un error si el proveedor lo rechaza (el fallo también queda anotado). */
export async function sendEmail(envio: EnvioEmail): Promise<{ id: string | null; proveedor: Proveedor }> {
  const proveedor: Proveedor = "resend";
  try {
    const id = await enviarConResend(envio);
    await anotarEnvio(envio, proveedor, "enviado", id, null);
    return { id, proveedor };
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    await anotarEnvio(envio, proveedor, "fallido", null, mensaje);
    throw error;
  }
}
