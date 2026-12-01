import { createDailyMeetingToken, dailyRoomName, ensureDailyRoom } from "@/lib/daily";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type LiveLesson = {
  fecha_inicio: string;
  duracion_minutos: number;
  acceso_previo_minutos: number;
  estado: "programada" | "en_directo" | "finalizada" | "cancelada";
};

export async function GET(_: Request, { params }: { params: Promise<{ leccionId: string }> }) {
  if (process.env.DAILY_CLASSROOM_ENABLED !== "true") {
    return NextResponse.json({ error: "El aula virtual no está disponible." }, { status: 404 });
  }

  const { leccionId } = await params;
  if (!/^\d+$/.test(leccionId)) return NextResponse.json({ error: "Lección no válida." }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para entrar al aula." }, { status: 401 });

  const admin = createAdminClient();
  const { data: perfil } = await admin
    .from("usuarios")
    .select("is_admin, nombre")
    .eq("id", user.id)
    .maybeSingle();
  const isConfiguredOwner = Boolean(process.env.DAILY_OWNER_USER_ID) && user.id === process.env.DAILY_OWNER_USER_ID;
  const isOwner = perfil?.is_admin === true || isConfiguredOwner;

  const { data: lesson, error: lessonError } = await admin
    .from("lecciones_curso")
    .select("id, modulo_id")
    .eq("id", Number(leccionId))
    .single();
  if (lessonError || !lesson) return NextResponse.json({ error: "Lección no encontrada." }, { status: 404 });

  const { data: module, error: moduleError } = await admin
    .from("modulos")
    .select("curso_id")
    .eq("id", lesson.modulo_id)
    .single();
  if (moduleError || !module?.curso_id) return NextResponse.json({ error: "Lección no disponible." }, { status: 404 });

  const { data: courseAccess } = await supabase.rpc("tiene_acceso", { p_curso_id: module.curso_id });
  const { data: moduleAccess } = courseAccess
    ? { data: false }
    : await supabase.rpc("tiene_acceso_modulo", { p_modulo_id: lesson.modulo_id });
  if (!courseAccess && !moduleAccess) return NextResponse.json({ error: "No tienes acceso a esta lección." }, { status: 403 });

  const { data: liveLesson, error: liveError } = await admin
    .from("lecciones_directo")
    .select("fecha_inicio, duracion_minutos, acceso_previo_minutos, estado")
    .eq("leccion_id", Number(leccionId))
    .single<LiveLesson>();
  if (liveError || !liveLesson) return NextResponse.json({ error: "No hay un directo configurado para esta lección." }, { status: 404 });
  if (liveLesson.estado === "cancelada") return NextResponse.json({ error: "Este directo ha sido cancelado." }, { status: 410 });
  if (liveLesson.estado === "finalizada") return NextResponse.json({ error: "Este directo ha finalizado." }, { status: 410 });

  const startsAt = new Date(liveLesson.fecha_inicio).getTime();
  const opensAt = startsAt - liveLesson.acceso_previo_minutos * 60_000;
  const closesAt = startsAt + liveLesson.duracion_minutos * 60_000;
  const now = Date.now();
  // The coach can enter early to prepare the room; participants follow the schedule.
  if (!Number.isFinite(startsAt) || (!isOwner && now < opensAt)) return NextResponse.json({ error: "El aula todavía no está abierta." }, { status: 423 });
  if (!isOwner && now > closesAt) return NextResponse.json({ error: "El aula ya ha cerrado." }, { status: 410 });

  if (!process.env.DAILY_API_KEY) {
    console.error("Missing Daily server configuration");
    return NextResponse.json({ error: "El aula no está configurada." }, { status: 503 });
  }

  const metadataName = [user.user_metadata?.nombre, user.user_metadata?.apellido]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join(" ");
  const userName = perfil?.nombre || metadataName || user.user_metadata?.full_name || user.email?.split("@")[0] || "Alumno";
  const room = await ensureDailyRoom(Number(leccionId));
  const token = await createDailyMeetingToken({
    roomName: dailyRoomName(Number(leccionId)),
    userId: user.id,
    userName,
    isOwner,
    expiresAt: new Date(closesAt),
  });

  return NextResponse.json({ roomUrl: room.url, token, userName, isOwner }, {
    headers: { "Cache-Control": "no-store" },
  });
}
