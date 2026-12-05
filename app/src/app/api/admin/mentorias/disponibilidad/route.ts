import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";

async function adminForRequest() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  return profile?.is_admin || (Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID) ? admin : null;
}

export async function PUT(request: NextRequest) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  try {
    const body = await request.json() as { windows?: Array<{ dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean }> };
    const windows = (body.windows ?? []).filter((item) => item.activo);
    if (windows.some((item) => !Number.isInteger(item.dia_semana) || item.dia_semana < 1 || item.dia_semana > 7 || !/^\d{2}:\d{2}$/.test(item.hora_inicio) || !/^\d{2}:\d{2}$/.test(item.hora_fin) || item.hora_fin <= item.hora_inicio)) throw new Error("Revisa las franjas horarias.");

    const { error: deletionError } = await admin.from("mentoria_agenda_disponibilidad").delete().gte("created_at", "1970-01-01T00:00:00.000Z");
    if (deletionError) throw deletionError;
    if (windows.length > 0) {
      const { error: insertError } = await admin.from("mentoria_agenda_disponibilidad").insert(windows);
      if (insertError) throw insertError;
    }
    const { data, error } = await admin.from("mentoria_agenda_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo").order("dia_semana").order("hora_inicio");
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido guardar la agenda." }, { status: 400 });
  }
}
