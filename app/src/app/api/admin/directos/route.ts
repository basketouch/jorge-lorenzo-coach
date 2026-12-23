import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function isAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  return profile?.is_admin === true || (Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID);
}

function schedulePayload(body: Record<string, unknown>) {
  const leccionId = Number(body.leccion_id);
  const startsAt = typeof body.fecha_inicio === "string" && /(?:Z|[+-]\d{2}:\d{2})$/i.test(body.fecha_inicio) ? new Date(body.fecha_inicio) : null;
  const duration = Number(body.duracion_minutos);
  const earlyAccess = Number(body.acceso_previo_minutos);
  const estado = body.estado;

  if (!Number.isInteger(leccionId) || leccionId < 1) throw new Error("Elige la lección de esta clase.");
  if (!startsAt || Number.isNaN(startsAt.getTime())) throw new Error("Indica una fecha y hora válidas.");
  if (!Number.isInteger(duration) || duration < 15 || duration > 480) throw new Error("La duración debe estar entre 15 y 480 minutos.");
  if (!Number.isInteger(earlyAccess) || earlyAccess < 0 || earlyAccess > 180) throw new Error("El acceso previo debe estar entre 0 y 180 minutos.");
  if (!['programada', 'en_directo', 'finalizada', 'cancelada'].includes(String(estado))) throw new Error("El estado no es válido.");

  return {
    leccion_id: leccionId,
    fecha_inicio: startsAt.toISOString(),
    duracion_minutos: duration,
    acceso_previo_minutos: earlyAccess,
    estado,
  };
}

export async function POST(request: NextRequest) {
  if (!await isAdmin()) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  try {
    const payload = schedulePayload(await request.json());
    const admin = createAdminClient();
    // These two legacy columns are still required by the previous Zoom schema.
    // Daily ignores them; the placeholder lets the same schedule table power the new classroom.
    const { data, error } = await admin
      .from("lecciones_directo")
      .upsert({ ...payload, zoom_meeting_id: "000000000", zoom_passcode: "" }, { onConflict: "leccion_id" })
      .select()
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido programar la clase." }, { status: 400 });
  }
}
