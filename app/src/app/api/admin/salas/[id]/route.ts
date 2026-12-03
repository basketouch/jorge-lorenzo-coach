import { createDailyMeetingToken, ensureNamedDailyRoom } from "@/lib/daily";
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
  const { estado } = await request.json() as { estado?: string };
  if (!['abierta', 'programada', 'finalizada', 'cancelada'].includes(String(estado))) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  const { data, error } = await access.admin.from("directos_abiertos").update({ estado, updated_at: new Date().toISOString() }).eq("id", id).select("id, estado").single();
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
  if (room.estado !== "finalizada" && room.estado !== "cancelada") {
    return NextResponse.json({ error: "Cierra o cancela la sala antes de eliminarla del histórico." }, { status: 400 });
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
