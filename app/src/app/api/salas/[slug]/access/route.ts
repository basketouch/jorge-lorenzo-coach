import { createGuestAccess, guestRoomCookieName, matchesRoomPassword } from "@/lib/open-live-room";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";

function closeTime(room: { fecha_inicio: string | null; duracion_minutos: number | null }) {
  return room.fecha_inicio && room.duracion_minutos
    ? new Date(new Date(room.fecha_inicio).getTime() + room.duracion_minutos * 60_000)
    : new Date(Date.now() + 12 * 60 * 60_000);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = await request.json() as { nombre?: string; password?: string };
    const nombre = body.nombre?.trim() || "Invitado";
    if (nombre.length < 2 || nombre.length > 60) throw new Error("Escribe el nombre con el que quieres aparecer en la sala.");
    if (!body.password) throw new Error("Escribe la contraseña de la sala.");

    const admin = createAdminClient();
    const { data: room, error } = await admin
      .from("directos_abiertos")
      .select("id, slug, password_hash, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado")
      .eq("slug", slug)
      .single();
    if (error || !room) return NextResponse.json({ error: "Esta sala ya no está disponible." }, { status: 404 });
    if (room.estado === "cancelada" || room.estado === "finalizada") return NextResponse.json({ error: "Esta sala ya está cerrada." }, { status: 410 });
    if (!matchesRoomPassword(body.password, room.password_hash)) return NextResponse.json({ error: "La contraseña no es correcta." }, { status: 401 });

    const now = Date.now();
    const opensAt = room.fecha_inicio ? new Date(room.fecha_inicio).getTime() - room.acceso_previo_minutos * 60_000 : now;
    const closesAt = closeTime(room).getTime();
    if (now < opensAt) return NextResponse.json({ error: "La sala aún no está abierta." }, { status: 423 });
    if (now > closesAt) return NextResponse.json({ error: "La sala ya ha cerrado." }, { status: 410 });

    const expiresAt = new Date(Math.min(closesAt, Date.now() + 12 * 60 * 60_000));
    const response = NextResponse.json({ redirect: `/sala/${slug}/aula` });
    response.cookies.set(guestRoomCookieName(slug), createGuestAccess(room.id, nombre, expiresAt), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      // The access form is under /sala, while the classroom obtains its
      // Daily token from /api/daily/open. Limit the signed pass to the API
      // surface so the browser sends it to the token route as well.
      path: "/api",
      expires: expiresAt,
    });
    return response;
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido abrir la sala." }, { status: 400 });
  }
}
