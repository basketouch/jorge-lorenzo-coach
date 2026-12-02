import { NextRequest, NextResponse } from "next/server";
import { correoCoach, parrafo, textoABloques, esc } from "@/lib/email-shell";
import { requireAdmin } from "@/lib/admin-guard";
import { sendEmail } from "@/lib/send-email";
import type { SupabaseClient } from "@supabase/supabase-js";

const MOTIVO_ALUMNO = "Recibes este correo porque eres alumno de El Laboratorio del Entrenador.";
const MOTIVO_DIRECTO = "Recibes este correo porque Jorge Lorenzo te lo ha escrito directamente.";

function buildHtml(asunto: string, contenido: string, motivo: string): string {
  return correoCoach({ title: esc(asunto), motivo, bodyHtml: textoABloques(contenido) });
}

/** «Alumno» = tiene alguna compra o acceso a un módulo. Si no lo es, el motivo no puede decir que lo sea. */
async function esAlumno(admin: SupabaseClient, email: string): Promise<boolean> {
  const { data: usuario } = await admin.from("usuarios").select("id").ilike("email", email).maybeSingle();
  if (!usuario?.id) return false;
  const [compras, accesos] = await Promise.all([
    admin.from("compras").select("id", { count: "exact", head: true }).eq("user_id", usuario.id),
    admin.from("accesos_modulo").select("user_id", { count: "exact", head: true }).eq("user_id", usuario.id),
  ]);
  return (compras.count ?? 0) > 0 || (accesos.count ?? 0) > 0;
}

export async function POST(req: NextRequest) {
  const { admin } = await requireAdmin();
  const { email, nombre, asunto, contenido } = await req.json();

  if (!email || !asunto || !contenido) {
    return NextResponse.json({ error: "email, asunto y contenido son obligatorios" }, { status: 400 });
  }

  try {
    await sendEmail({
      to: email,
      toName: nombre ?? email,
      subject: asunto,
      html: buildHtml(asunto, contenido, (await esAlumno(admin, email)) ? MOTIVO_ALUMNO : MOTIVO_DIRECTO),
      tipo: "email_admin",
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error al enviar" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
