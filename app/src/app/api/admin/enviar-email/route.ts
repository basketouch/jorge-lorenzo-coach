import { NextRequest, NextResponse } from "next/server";
import { correoCoach, parrafo, textoABloques, esc } from "@/lib/email-shell";
import { requireAdmin } from "@/lib/admin-guard";
import { sendEmail } from "@/lib/send-email";
import type { SupabaseClient } from "@supabase/supabase-js";

const MOTIVO_ALUMNO = "Recibes este correo porque eres alumno de El Laboratorio del Entrenador.";
const MOTIVO_CUENTA = "Recibes este correo porque tienes una cuenta en jorgelorenzo.coach.";

function buildHtml(asunto: string, contenido: string, motivo: string): string {
  return correoCoach({ title: esc(asunto), motivo, bodyHtml: textoABloques(contenido) });
}

/**
 * Motivo real del envío según la relación del destinatario con la web:
 * alumno (compra o acceso a un módulo), cuenta sin compra (p. ej. alta por un recurso gratuito) o ninguna.
 */
async function motivoDe(admin: SupabaseClient, email: string): Promise<string | null> {
  const { data: usuario } = await admin.from("usuarios").select("id").ilike("email", email).maybeSingle();
  if (!usuario?.id) return null;
  const [compras, accesos] = await Promise.all([
    admin.from("compras").select("id", { count: "exact", head: true }).eq("user_id", usuario.id),
    admin.from("accesos_modulo").select("user_id", { count: "exact", head: true }).eq("user_id", usuario.id),
  ]);
  return (compras.count ?? 0) > 0 || (accesos.count ?? 0) > 0 ? MOTIVO_ALUMNO : MOTIVO_CUENTA;
}

export async function POST(req: NextRequest) {
  const { admin } = await requireAdmin();
  const { email, nombre, asunto, contenido } = await req.json();

  if (!email || !asunto || !contenido) {
    return NextResponse.json({ error: "email, asunto y contenido son obligatorios" }, { status: 400 });
  }

  const motivo = await motivoDe(admin, email);
  if (!motivo) {
    return NextResponse.json(
      { error: "Esta persona no tiene cuenta en la web, así que no hay motivo para escribirle desde aquí. Usa el Hub." },
      { status: 409 },
    );
  }

  try {
    await sendEmail({
      to: email,
      toName: nombre ?? email,
      subject: asunto,
      html: buildHtml(asunto, contenido, motivo),
      tipo: "email_admin",
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error al enviar" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
