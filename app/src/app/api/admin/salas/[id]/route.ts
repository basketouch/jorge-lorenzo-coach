import { createDailyMeetingToken, ensureNamedDailyRoom } from "@/lib/daily";
import { hashRoomPassword } from "@/lib/open-live-room";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function getAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  const isOwner = Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID;
  return profile?.is_admin === true || isOwner ? { user, admin } : null;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAdmin();
  if (!access) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const { id } = await params;
  const body = await request.json() as Record<string, unknown>;
  const updates: Record<string, string | number | null> = { updated_at: new Date().toISOString() };

  if ("estado" in body) {
    if (!['abierta', 'programada', 'finalizada', 'cancelada'].includes(String(body.estado))) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
    updates.estado = String(body.estado);
  }
  if ("titulo" in body) {
    const titulo = typeof body.titulo === "string" ? body.titulo.trim() : "";
    if (titulo.length < 3 || titulo.length > 120) return NextResponse.json({ error: "Escribe un título de entre 3 y 120 caracteres." }, { status: 400 });
    updates.titulo = titulo;
  }
  if ("descripcion" in body) {
    if (typeof body.descripcion !== "string" || body.descripcion.length > 500) return NextResponse.json({ error: "La nota no es válida." }, { status: 400 });
    updates.descripcion = body.descripcion.trim() || null;
  }
  if ("fecha_inicio" in body) {
    const fecha = typeof body.fecha_inicio === "string" ? new Date(body.fecha_inicio) : null;
    if (!fecha || Number.isNaN(fecha.getTime())) return NextResponse.json({ error: "Indica una fecha y hora válidas." }, { status: 400 });
    updates.fecha_inicio = fecha.toISOString();
  }
  if ("duracion_minutos" in body) {
    const duracion = Number(body.duracion_minutos);
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 480) return NextResponse.json({ error: "La duración debe estar entre 15 y 480 minutos." }, { status: 400 });
    updates.duracion_minutos = duracion;
  }
  if ("acceso_previo_minutos" in body) {
    const accesoPrevio = Number(body.acceso_previo_minutos);
    if (!Number.isInteger(accesoPrevio) || accesoPrevio < 0 || accesoPrevio > 180) return NextResponse.json({ error: "El acceso previo debe estar entre 0 y 180 minutos." }, { status: 400 });
    updates.acceso_previo_minutos = accesoPrevio;
  }
  if ("password" in body) {
    if (typeof body.password !== "string" || body.password.length < 6 || body.password.length > 128) return NextResponse.json({ error: "La contraseña debe tener entre 6 y 128 caracteres." }, { status: 400 });
    updates.password_hash = hashRoomPassword(body.password);
  }

  const { data, error } = await access.admin.from("directos_abiertos").update(updates).eq("id", id).select("id, slug, titulo, descripcion, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado, created_at, updated_at").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data });
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAdmin();
  if (!access) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const { id } = await params;
  const { data: room, error: findError } = await access.admin
    .from("directos_abiertos")
    .select("id, titulo, estado")
    .eq("id", id)
    .maybeSingle();

  if (findError || !room) return NextResponse.json({ error: "Sala no encontrada." }, { status: 404 });
  if (room.estado !== "finalizada" && room.estado !== "cancelada" && room.estado !== "programada") {
    return NextResponse.json({ error: "Solo puedes eliminar reuniones programadas o salas del histórico." }, { status: 400 });
  }

  const { error } = await access.admin.from("directos_abiertos").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ data: { id } });
}

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await getAdmin();
  if (!access) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  const { id } = await params;
  const { data: room, error } = await access.admin.from("directos_abiertos").select("id, titulo, estado, fecha_inicio, duracion_minutos, daily_room_name").eq("id", id).single();
  if (error || !room) return NextResponse.json({ error: "Sala no encontrada." }, { status: 404 });
  if (room.estado === "cancelada" || room.estado === "finalizada") return NextResponse.json({ error: "Esta sala ya está cerrada." }, { status: 410 });
  if (!process.env.DAILY_API_KEY) return NextResponse.json({ error: "Daily no está configurado." }, { status: 503 });

  const scheduledEnd = room.fecha_inicio && room.duracion_minutos
    ? new Date(new Date(room.fecha_inicio).getTime() + room.duracion_minutos * 60_000)
    : null;
  const expiresAt = scheduledEnd && scheduledEnd > new Date() ? scheduledEnd : new Date(Date.now() + 12 * 60 * 60_000);
  const dailyRoom = await ensureNamedDailyRoom(room.daily_room_name);
  const ownerName = "Jorge Lorenzo";
  const token = await createDailyMeetingToken({ roomName: room.daily_room_name, userId: access.user.id, userName: ownerName, isOwner: true, expiresAt });
  return NextResponse.json({ roomUrl: dailyRoom.url, token, userName: ownerName, isOwner: true }, { headers: { "Cache-Control": "no-store" } });
}
