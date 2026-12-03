import { createGuestAccess, guestRoomCookieName, matchesRoomPassword } from "@/lib/open-live-room";
import { MARKETING_CONSENT_VERSION, ORIGEN_HUB } from "@/lib/marketing-consent";
import { createAdminClient } from "@/lib/supabase-admin";
import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";

function closeTime(room: { fecha_inicio: string | null; duracion_minutos: number | null }) {
  return room.fecha_inicio && room.duracion_minutos
    ? new Date(new Date(room.fecha_inicio).getTime() + room.duracion_minutos * 60_000)
    : new Date(Date.now() + 12 * 60 * 60_000);
}

async function reportGuestLead(input: { room: { id: string; slug: string; titulo: string }; email: string; nombre: string; consentimiento: boolean }) {
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!endpoint || !secret) return;
  try {
    const leadKey = createHash("sha256").update(`${input.room.id}:${input.email}`).digest("hex");
    const contact = {
      project: "jorge_lorenzo_coach",
      event_type: "contact_upsert",
      event_id: `sala:${leadKey}`,
      email: input.email,
      first_name: input.nombre,
      source: ORIGEN_HUB.sala,
      lifecycle: "lead",
      preferred_language: "es",
      payload: { asset: "sala-enlace", room_slug: input.room.slug, room_title: input.room.titulo },
      ...(input.consentimiento ? {
        email_marketing_consent: true,
        consent_text_version: MARKETING_CONSENT_VERSION,
      } : {}),
    };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify(contact),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) console.error("sala-access: el Hub rechazó el lead:", response.status, (await response.text()).slice(0, 300));
  } catch (error) {
    // El acceso a una sala gratuita no debe depender de que el CRM esté disponible.
    console.error("sala-access: no se ha podido registrar el lead:", error);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = await request.json() as { nombre?: string; email?: string; password?: string; consentimiento?: boolean };
    const nombre = body.nombre?.trim() || "Invitado";
    const email = body.email?.trim().toLowerCase() || "";
    if (nombre.length < 2 || nombre.length > 60) throw new Error("Escribe el nombre con el que quieres aparecer en la sala.");
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new Error("Escribe un email válido.");
    if (!body.password) throw new Error("Escribe la contraseña de la sala.");

    const admin = createAdminClient();
    const { data: room, error } = await admin
      .from("directos_abiertos")
      .select("id, slug, titulo, password_hash, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado")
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
    await reportGuestLead({ room, email, nombre, consentimiento: body.consentimiento === true });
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
