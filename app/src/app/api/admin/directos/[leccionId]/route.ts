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

function parseId(value: string) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new Error("Clase no válida.");
  return id;
}

function schedulePatch(body: Record<string, unknown>) {
  const startsAt = typeof body.fecha_inicio === "string" && /(?:Z|[+-]\d{2}:\d{2})$/i.test(body.fecha_inicio) ? new Date(body.fecha_inicio) : null;
  const duration = Number(body.duracion_minutos);
  const earlyAccess = Number(body.acceso_previo_minutos);
  const estado = body.estado;
  if (!startsAt || Number.isNaN(startsAt.getTime())) throw new Error("Indica una fecha y hora válidas.");
  if (!Number.isInteger(duration) || duration < 15 || duration > 480) throw new Error("La duración debe estar entre 15 y 480 minutos.");
  if (!Number.isInteger(earlyAccess) || earlyAccess < 0 || earlyAccess > 180) throw new Error("El acceso previo debe estar entre 0 y 180 minutos.");
  if (!['programada', 'en_directo', 'finalizada', 'cancelada'].includes(String(estado))) throw new Error("El estado no es válido.");

  return { fecha_inicio: startsAt.toISOString(), duracion_minutos: duration, acceso_previo_minutos: earlyAccess, estado };
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ leccionId: string }> }) {
  if (!await isAdmin()) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  try {
    const { leccionId } = await params;
    const admin = createAdminClient();
    const { data, error } = await admin.from("lecciones_directo").update(schedulePatch(await request.json())).eq("leccion_id", parseId(leccionId)).select().single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido guardar la clase." }, { status: 400 });
  }
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ leccionId: string }> }) {
  if (!await isAdmin()) return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  try {
    const { leccionId } = await params;
    const admin = createAdminClient();
    const { error } = await admin.from("lecciones_directo").delete().eq("leccion_id", parseId(leccionId));
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido eliminar el directo." }, { status: 400 });
  }
}
