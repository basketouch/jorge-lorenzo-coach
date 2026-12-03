import { createDailyMeetingToken, ensureNamedDailyRoom } from "@/lib/daily";
import { guestRoomCookieName, readGuestAccess } from "@/lib/open-live-room";
import { createAdminClient } from "@/lib/supabase-admin";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (process.env.DAILY_CLASSROOM_ENABLED !== "true") return NextResponse.json({ error: "La sala no está disponible." }, { status: 404 });
  const { slug } = await params;
  const access = readGuestAccess((await cookies()).get(guestRoomCookieName(slug))?.value);
  if (!access) return NextResponse.json({ error: "Escribe tu nombre y la contraseña para entrar." }, { status: 401 });

  const admin = createAdminClient();
  const { data: room, error } = await admin
    .from("directos_abiertos")
    .select("id, estado, fecha_inicio, duracion_minutos, acceso_previo_minutos, daily_room_name")
    .eq("slug", slug)
    .single();
  if (error || !room || room.id !== access.roomId) return NextResponse.json({ error: "Esta sala ya no está disponible." }, { status: 404 });
  if (room.estado === "cancelada" || room.estado === "finalizada") return NextResponse.json({ error: "Esta sala ya está cerrada." }, { status: 410 });

  const now = Date.now();
  const opensAt = room.fecha_inicio ? new Date(room.fecha_inicio).getTime() - room.acceso_previo_minutos * 60_000 : now;
  const closesAt = room.fecha_inicio && room.duracion_minutos
    ? new Date(room.fecha_inicio).getTime() + room.duracion_minutos * 60_000
    : Date.now() + 12 * 60 * 60_000;
  if (now < opensAt) return NextResponse.json({ error: "La sala aún no está abierta." }, { status: 423 });
  if (now > closesAt) return NextResponse.json({ error: "La sala ya ha cerrado." }, { status: 410 });
  if (!process.env.DAILY_API_KEY) return NextResponse.json({ error: "Daily no está configurado." }, { status: 503 });

  const dailyRoom = await ensureNamedDailyRoom(room.daily_room_name);
  const token = await createDailyMeetingToken({
    roomName: room.daily_room_name,
    userId: access.guestId,
    userName: access.name,
    isOwner: false,
    expiresAt: new Date(Math.min(closesAt, access.exp * 1000)),
  });
  return NextResponse.json({ roomUrl: dailyRoom.url, token, userName: access.name, isOwner: false }, { headers: { "Cache-Control": "no-store" } });
}
