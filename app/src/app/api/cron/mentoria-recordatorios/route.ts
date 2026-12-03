import { sendMentoringReminder } from "@/lib/mentoria-email";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

type Reminder = "24h" | "1h";

function range(minutesFromNow: number, toleranceMinutes: number) {
  const now = Date.now();
  return {
    from: new Date(now + (minutesFromNow - toleranceMinutes) * 60_000).toISOString(),
    to: new Date(now + (minutesFromNow + toleranceMinutes) * 60_000).toISOString(),
  };
}

export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const jobs: Array<{ kind: Reminder; from: string; to: string; column: "recordatorio_24h_enviado_at" | "recordatorio_1h_enviado_at" }> = [
    { kind: "24h", ...range(24 * 60, 35), column: "recordatorio_24h_enviado_at" },
    { kind: "1h", ...range(60, 35), column: "recordatorio_1h_enviado_at" },
  ];
  let sent = 0;
  let reviewed = 0;

  for (const job of jobs) {
    const { data: bookings, error } = await admin.from("mentoria_reservas")
      .select("id, servicio_id, nombre, email, fecha_inicio, fecha_fin")
      .eq("estado", "confirmada")
      .is(job.column, null)
      .gte("fecha_inicio", job.from)
      .lt("fecha_inicio", job.to);
    if (error) return NextResponse.json({ error: "No se han podido cargar las reservas." }, { status: 500 });
    reviewed += bookings?.length ?? 0;
    if (!bookings?.length) continue;

    const serviceIds = [...new Set(bookings.map((booking) => booking.servicio_id))];
    const { data: services } = await admin.from("mentoria_servicios").select("id, titulo").in("id", serviceIds);
    const serviceTitles = new Map((services ?? []).map((service) => [service.id, service.titulo]));

    for (const booking of bookings) {
      const serviceTitle = serviceTitles.get(booking.servicio_id);
      if (!serviceTitle) continue;
      try {
        await sendMentoringReminder({ ...booking, serviceTitle }, job.kind === "24h" ? 24 : 1);
        const { error: updateError } = await admin.from("mentoria_reservas")
          .update({ [job.column]: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("id", booking.id)
          .is(job.column, null);
        if (!updateError) sent += 1;
      } catch (emailError) {
        console.error(`mentoria: recordatorio ${job.kind} fallido`, booking.id, emailError);
      }
    }
  }

  return NextResponse.json({ ok: true, reviewed, sent });
}
