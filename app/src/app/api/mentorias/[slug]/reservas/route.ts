import { calculateMentoringSlots, MENTORING_BOOKING_HORIZON_DAYS } from "@/lib/mentoria-slots";
import { addDays, madridDateKey, madridDateTimeToUtc, MentoringService } from "@/lib/mentoria";
import { INSIDE_LIFE_CONSENT_VERSION, ORIGEN_HUB } from "@/lib/marketing-consent";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";

async function reportMentoringLead(input: { bookingId: string; service: { slug: string; titulo: string }; email: string; nombre: string; startsAt: string; insideLife: boolean }) {
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!endpoint || !secret) return;
  try {
    const fingerprint = createHash("sha256").update(`${input.bookingId}:${input.email}`).digest("hex");
    await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach", event_type: "contact_upsert", event_id: `mentoria:${fingerprint}`,
        email: input.email, first_name: input.nombre, source: ORIGEN_HUB.mentoria, lifecycle: "lead", preferred_language: "es",
        payload: { asset: "mentoria", service_slug: input.service.slug, service_title: input.service.titulo, booking_id: input.bookingId, starts_at: input.startsAt },
        ...(input.insideLife ? { email_marketing_consent: true, consent_text_version: INSIDE_LIFE_CONSENT_VERSION } : {}),
      }), cache: "no-store", signal: AbortSignal.timeout(5_000),
    });
  } catch (error) { console.error("mentoria: no se ha podido registrar el lead:", error); }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = await request.json() as { nombre?: string; email?: string; inicio?: string; mensaje?: string; inside_life?: boolean };
    const nombre = body.nombre?.trim() || "";
    let email = body.email?.trim().toLowerCase() || "";
    if (nombre.length < 2 || nombre.length > 100) throw new Error("Escribe tu nombre completo.");
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) throw new Error("Escribe un email válido.");
    if (!body.inicio || Number.isNaN(new Date(body.inicio).getTime())) throw new Error("Elige un horario disponible.");

    const admin = createAdminClient();
    const { data: service, error } = await admin.from("mentoria_servicios").select("*").eq("slug", slug).eq("activo", true).maybeSingle();
    if (error || !service) return NextResponse.json({ error: "Este servicio ya no está disponible." }, { status: 404 });

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    // Con sesión iniciada la reserva va siempre al email de la cuenta.
    if (user?.email) email = user.email.toLowerCase();
    if (service.acceso === "alumnos") {
      if (!user) return NextResponse.json({ error: "Inicia sesión con tu cuenta de alumno para reservar esta mentoría." }, { status: 401 });
      const { data: purchase } = await admin.from("compras").select("id").eq("user_id", user.id).eq("curso_id", service.curso_id).maybeSingle();
      if (!purchase) return NextResponse.json({ error: "Esta mentoría está reservada a alumnos de este curso." }, { status: 403 });
    }

    // Libera pagos abandonados para que no bloqueen la agenda compartida.
    await admin.from("mentoria_reservas").update({ estado: "cancelada", updated_at: new Date().toISOString() }).eq("estado", "pendiente_pago").lt("pago_expira_en", new Date().toISOString());

    const selectedDate = madridDateKey(new Date(body.inicio));
    const today = madridDateKey();
    if (selectedDate < today || selectedDate > addDays(today, MENTORING_BOOKING_HORIZON_DAYS)) throw new Error("Ese horario está fuera del periodo de reserva.");
    const start = madridDateTimeToUtc(selectedDate, "00:00");
    const horizon = madridDateTimeToUtc(addDays(selectedDate, 2), "00:00");
    const reservationWindowStart = new Date(start.getTime() - 6 * 60 * 60_000).toISOString();
    const [{ data: availability }, { data: reservations }, { data: blocks }] = await Promise.all([
      admin.from("mentoria_agenda_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo"),
      admin.from("mentoria_reservas").select("fecha_inicio, fecha_fin, fecha_bloqueo_fin").in("estado", ["pendiente_pago", "confirmada", "realizada"]).gte("fecha_inicio", reservationWindowStart).lt("fecha_inicio", horizon.toISOString()),
      admin.from("mentoria_bloqueos").select("inicio, fin").lt("inicio", horizon.toISOString()).gt("fin", start.toISOString()),
    ]);
    const allowed = calculateMentoringSlots({ service: service as MentoringService, availability: availability ?? [], reserved: (reservations ?? []).map((item) => ({ inicio: item.fecha_inicio, fin: item.fecha_bloqueo_fin || item.fecha_fin })), blocked: blocks ?? [], from: selectedDate, days: 1 });
    const selected = allowed.find((slot) => slot.start === new Date(body.inicio!).toISOString());
    if (!selected) return NextResponse.json({ error: "Ese horario acaba de dejar de estar disponible. Elige otro." }, { status: 409 });

    const { data: booking, error: insertError } = await admin.from("mentoria_reservas").insert({
      servicio_id: service.id, usuario_id: user?.id ?? null, nombre, email, fecha_inicio: selected.start, fecha_fin: selected.end, fecha_bloqueo_fin: new Date(new Date(selected.end).getTime() + service.descanso_minutos * 60_000).toISOString(),
      mensaje: body.mensaje?.trim().slice(0, 1_000) || null,
    }).select("id, fecha_inicio, fecha_fin").single();
    if (insertError) {
      if (insertError.code === "23P01") return NextResponse.json({ error: "Ese horario acaba de reservarse. Elige otro." }, { status: 409 });
      throw insertError;
    }
    void reportMentoringLead({ bookingId: booking.id, service, email, nombre, startsAt: booking.fecha_inicio, insideLife: body.inside_life === true });
    return NextResponse.json({ data: booking }, { status: 201 });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido confirmar la reserva." }, { status: 400 });
  }
}
