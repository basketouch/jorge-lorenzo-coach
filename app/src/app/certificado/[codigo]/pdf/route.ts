import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import { generarCertificadoPdf } from "@/lib/certificado-pdf";

export const dynamic = "force-dynamic";

const SITIO = "https://www.jorgelorenzo.coach";

// Descarga directa del certificado en PDF. Cualquiera con el enlace puede verlo, igual que la página de verificación.
export async function GET(_request: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!/^[A-Z0-9]{10}$/i.test(codigo)) return new NextResponse("No encontrado", { status: 404 });

  const admin = createAdminClient();
  const { data: cert } = await admin
    .from("certificados")
    .select("ficha_edicion, curso_id, codigo, nombre, minutos_video, minutos_sesion, emitido_en, revocado")
    .eq("codigo", codigo.toUpperCase())
    .maybeSingle();
  if (!cert || cert.revocado) return new NextResponse("No encontrado", { status: 404 });

  const pdf = await generarCertificadoPdf({
    cursoId: cert.curso_id, ficha:cert.ficha_edicion,
    nombre: cert.nombre,
    codigo: cert.codigo,
    minutosVideo: cert.minutos_video,
    minutosSesion: cert.minutos_sesion,
    emitidoEn: cert.emitido_en,
    url: `${SITIO}/certificado/${cert.codigo}`,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Certificado-${cert.ficha_edicion ? "Curso" : cert.curso_id === 6 ? "Scouting" : "Laboratorio-del-Entrenador"}-${cert.codigo}.pdf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
