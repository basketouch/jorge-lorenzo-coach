import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { calculateMentoringSlots } from "@/lib/mentoria-slots";
import { MentoringService } from "@/lib/mentoria";
import { sendMentoringCancellation, sendMentoringConfirmation, sendMentoringInternalNotice, sendMentoringRescheduled } from "@/lib/mentoria-email";
import { NextRequest, NextResponse } from "next/server";

async function adminForRequest() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  return profile?.is_admin || (Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID) ? admin : null;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json() as { estado?: string; nota_interna?: string; fecha_inicio?: string; reenviar_confirmacion?: boolean };
    const { data: previous, error: previousError } = await admin.from("mentoria_reservas")
      .select("id, servicio_id, nombre, email, fecha_inicio, fecha_fin, estado").eq("id", id).maybeSingle();
    if (previousError || !previous) throw new Error("No se ha encontrado la reserva.");
    const { data: service, error: serviceError } = await admin.from("mentoria_servicios").select("*").eq("id", previous.servicio_id).maybeSingle();
    if (serviceError || !service) throw new Error("No se ha encontrado el servicio de esta reserva.");
    const patch: Record<string, string | null> = { updated_at: new Date().toISOString() };
    let reprogramada = false;
    if (body.fecha_inicio !== undefined) {
      const requested = new Date(body.fecha_inicio);
      if (Number.isNaN(requested.getTime())) throw new Error("Elige una fecha y hora válidas.");
      const now = new Date(); const horizon = new Date(now.getTime() + 25 * 24 * 60 * 60_000);
      const [{ data: availability }, { data: reservations }, { data: blocks }] = await Promise.all([
        admin.from("mentoria_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo").eq("servicio_id", service.id),
        admin.from("mentoria_reservas").select("id, fecha_inicio, fecha_fin").eq("servicio_id", service.id).in("estado", ["pendiente_pago", "confirmada", "realizada"]).neq("id", id).lt("fecha_inicio", horizon.toISOString()).gt("fecha_fin", now.toISOString()),
        admin.from("mentoria_bloqueos").select("inicio, fin").lt("inicio", horizon.toISOString()).gt("fin", now.toISOString()),
      ]);
      const slot = calculateMentoringSlots({
        service: service as MentoringService, availability: availability ?? [],
        reserved: (reservations ?? []).map((item) => ({ inicio: item.fecha_inicio, fin: new Date(new Date(item.fecha_fin).getTime() + service.descanso_minutos * 60_000).toISOString() })),
        blocked: blocks ?? [],
      }).find((item) => item.start === requested.toISOString());
      if (!slot) throw new Error("Ese horario ya no está disponible. Elige otro.");
      patch.fecha_inicio = slot.start; patch.fecha_fin = slot.end;
      patch.recordatorio_24h_enviado_at = null; patch.recordatorio_1h_enviado_at = null;
      reprogramada = slot.start !== previous.fecha_inicio;
    }
    if (body.estado !== undefined) {
      if (!['confirmada', 'cancelada', 'realizada', 'no_asistio'].includes(body.estado)) throw new Error("Estado de reserva no válido.");
      patch.estado = body.estado;
    }
    if (body.nota_interna !== undefined) patch.nota_interna = body.nota_interna.trim().slice(0, 1_000) || null;
    const { data, error } = await admin.from("mentoria_reservas").update(patch).eq("id", id).select("id, servicio_id, nombre, email, fecha_inicio, fecha_fin, estado, nota_interna").single();
    if (error) throw error;
    const emailReservation = { ...data, serviceTitle: service.titulo };
    if (reprogramada) {
      await sendMentoringRescheduled(emailReservation).catch((emailError) => console.error("mentoria: aviso de cambio fallido", emailError));
      await sendMentoringInternalNotice(emailReservation, "rescheduled").catch((emailError) => console.error("mentoria: aviso interno de cambio fallido", emailError));
    }
    if (body.estado === "cancelada" && previous.estado !== "cancelada") {
      await sendMentoringCancellation(emailReservation).catch((emailError) => console.error("mentoria: aviso de cancelación fallido", emailError));
      await sendMentoringInternalNotice(emailReservation, "cancelled").catch((emailError) => console.error("mentoria: aviso interno de cancelación fallido", emailError));
    }
    if (body.reenviar_confirmacion) await sendMentoringConfirmation(emailReservation, { resend: true }).catch((emailError) => console.error("mentoria: reenvío de confirmación fallido", emailError));
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido actualizar la reserva." }, { status: 400 });
  }
}
