import { calculateMentoringSlots, MENTORING_BOOKING_HORIZON_DAYS } from "@/lib/mentoria-slots";
import { addDays, madridDateKey, madridDateTimeToUtc, MentoringService } from "@/lib/mentoria";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const { data: service, error } = await admin.from("mentoria_servicios").select("*").eq("slug", slug).eq("activo", true).maybeSingle();
  if (error || !service) return NextResponse.json({ error: "Este servicio no está disponible." }, { status: 404 });
  const today = madridDateKey();
  const requestedFrom = request.nextUrl.searchParams.get("from");
  const maxDate = addDays(today, MENTORING_BOOKING_HORIZON_DAYS);
  const from = requestedFrom && /^\d{4}-\d{2}-\d{2}$/.test(requestedFrom) && requestedFrom >= today && requestedFrom <= maxDate ? requestedFrom : today;
  const requestedDays = Number(request.nextUrl.searchParams.get("days"));
  const days = Number.isInteger(requestedDays) && requestedDays >= 1 && requestedDays <= 35 ? requestedDays : 31;
  const start = madridDateTimeToUtc(from, "00:00");
  const end = madridDateTimeToUtc(addDays(from, days + 1), "00:00");
  const [{ data: availability }, { data: reservations }, { data: blocks }] = await Promise.all([
    admin.from("mentoria_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo").eq("servicio_id", service.id),
    admin.from("mentoria_reservas").select("fecha_inicio, fecha_fin").eq("servicio_id", service.id).in("estado", ["confirmada", "realizada"]).lt("fecha_inicio", end.toISOString()).gt("fecha_fin", start.toISOString()),
    admin.from("mentoria_bloqueos").select("inicio, fin").lt("inicio", end.toISOString()).gt("fin", start.toISOString()),
  ]);
  const slots = calculateMentoringSlots({
    service: service as MentoringService,
    availability: availability ?? [],
    reserved: (reservations ?? []).map((item) => ({ inicio: item.fecha_inicio, fin: new Date(new Date(item.fecha_fin).getTime() + service.descanso_minutos * 60_000).toISOString() })),
    blocked: blocks ?? [],
    from,
    days,
  });
  return NextResponse.json({ data: { service, slots } }, { headers: { "Cache-Control": "no-store" } });
}
