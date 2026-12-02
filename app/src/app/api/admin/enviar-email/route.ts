import { NextRequest, NextResponse } from "next/server";
import { correoCoach, parrafo, textoABloques, esc } from "@/lib/email-shell";
import { requireAdmin } from "@/lib/admin-guard";
import { sendEmail } from "@/lib/send-email";

function buildHtml(asunto: string, contenido: string): string {
  return correoCoach({ title: esc(asunto), motivo: "Recibes este correo porque eres alumno de El Laboratorio del Entrenador.", bodyHtml: textoABloques(contenido) });
}

export async function POST(req: NextRequest) {
  await requireAdmin();
  const { email, nombre, asunto, contenido } = await req.json();

  if (!email || !asunto || !contenido) {
    return NextResponse.json({ error: "email, asunto y contenido son obligatorios" }, { status: 400 });
  }

  try {
    await sendEmail({
      to: email,
      toName: nombre ?? email,
      subject: asunto,
      html: buildHtml(asunto, contenido),
      tipo: "email_admin",
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error al enviar" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
