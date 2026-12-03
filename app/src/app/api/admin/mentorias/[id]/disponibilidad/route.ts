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

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json() as { windows?: Array<{ dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean }> };
    const windows = (body.windows ?? []).filter((item) => item.activo);
    if (windows.some((item) => !Number.isInteger(item.dia_semana) || item.dia_semana < 1 || item.dia_semana > 7 || !/^\d{2}:\d{2}$/.test(item.hora_inicio) || !/^\d{2}:\d{2}$/.test(item.hora_fin) || item.hora_fin <= item.hora_inicio)) throw new Error("Revisa las franjas horarias.");
    const { error: deletionError } = await admin.from("mentoria_disponibilidad").delete().eq("servicio_id", id);
    if (deletionError) throw deletionError;
    if (windows.length > 0) {
      const { error } = await admin.from("mentoria_disponibilidad").insert(windows.map((item) => ({ ...item, servicio_id: id })));
      if (error) throw error;
    }
    return NextResponse.json({ data: windows });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido guardar la disponibilidad." }, { status: 400 });
  }
}
