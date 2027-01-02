import { fullLabEntitlement } from "@/lib/course-installments/store";
import { programa, minutosPrograma } from "@/lib/edicion-directos";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { estadoCertificado, MINUTOS_SCOUTING, MINUTOS_VIDEO_LABORATORIO, UMBRAL_VISIONADO } from "@/lib/certificado";
import { NextRequest, NextResponse } from "next/server";

const CURSO_SLUG = "laboratorio-2526";

// Emite (o actualiza) el certificado del alumno que ha iniciado sesión.
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para pedir tu certificado." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { nombre?: unknown; scouting?: boolean; cursoId?: number };
  const nombre = typeof body.nombre === "string" ? body.nombre.replace(/\s+/g, " ").trim() : "";
  if (nombre.length < 2 || nombre.length > 120) {
    return NextResponse.json({ error: "Escribe tu nombre completo tal como quieres que figure en el certificado." }, { status: 400 });
  }

  const admin = createAdminClient();
  const personalizada=body.cursoId!==undefined;
  const edicion=personalizada && Number.isSafeInteger(body.cursoId) ? await programa(admin,Number(body.cursoId)) : null;
  if(personalizada && !edicion?.certificado) return NextResponse.json({error:"Certificado no disponible."},{status:404});
  const { data: curso } = edicion ? {data:{id:edicion.cursoId}} : await admin.from("cursos").select("id").eq("slug", body.scouting === true ? SCOUTING_SLUG : CURSO_SLUG).maybeSingle();
  if (!curso) return NextResponse.json({ error: "Curso no encontrado." }, { status: 404 });

  const { data: acceso } = await supabase.rpc("tiene_acceso", { p_curso_id: curso.id });
  if (!acceso) return NextResponse.json({ error: "El certificado es para quienes tienen el curso completo." }, { status: 403 });

  if(!await fullLabEntitlement(user.id,curso.id).catch(()=>false))return NextResponse.json({error:"El certificado estará disponible cuando se complete el pago del Laboratorio."},{status:403});

  const estado = await estadoCertificado(admin, user.id, curso.id, edicion);
  if (!estado.abierto) return NextResponse.json({error:"El certificado se habilita al finalizar el último directo."},{status:409});
  if (!estado.elegible) {
    return NextResponse.json(
      { error: edicion ? "Completa todas las sesiones." : curso.id === 6 ? "Completa las tres sesiones en directo o mediante las grabaciones." : `Aún no puedes pedirlo: llevas ${estado.leccionesVistas} de ${estado.leccionesTotal} vídeos vistos (se cuentan los vídeos vistos al menos al ${UMBRAL_VISIONADO} %).` },
      { status: 409 },
    );
  }
  if (estado.certificado?.revocado) {
    return NextResponse.json({ error: "Este certificado está anulado. Escribe a Jorge si crees que es un error." }, { status: 403 });
  }

  if(edicion && estado.certificado) return NextResponse.json({codigo:estado.certificado.codigo});
  const ahora = new Date().toISOString();
  const { data, error } = await admin
    .from("certificados")
    .upsert(
      {
        user_id: user.id,
        curso_id: curso.id,
        nombre,
        minutos_video: edicion ? minutosPrograma(edicion) : curso.id === 6 ? MINUTOS_SCOUTING : MINUTOS_VIDEO_LABORATORIO,
        minutos_sesion: edicion ? 0 : estado.minutosSesion,
        umbral_visionado: edicion?.grabacion ?? UMBRAL_VISIONADO,
        ...(edicion?{ficha_edicion:{nombre:edicion.nombre,sesiones:edicion.sesiones.length}}:{}),
        actualizado_en: ahora,
      },
      { onConflict: "user_id,curso_id" },
    )
    .select("codigo")
    .single();
  if (error || !data) return NextResponse.json({ error: "No se ha podido emitir el certificado. Inténtalo de nuevo." }, { status: 500 });

  return NextResponse.json({ codigo: data.codigo });
}
