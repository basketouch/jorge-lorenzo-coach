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
    const body = await request.json() as { windows?: Array<{ dia_semana: number; hora_inicio: string; hora_fin: string; activo: boolean }>; sync?: boolean };
    const windows = (body.windows ?? []).filter((item) => item.activo);
    if (windows.some((item) => !Number.isInteger(item.dia_semana) || item.dia_semana < 1 || item.dia_semana > 7 || !/^\d{2}:\d{2}$/.test(item.hora_inicio) || !/^\d{2}:\d{2}$/.test(item.hora_fin) || item.hora_fin <= item.hora_inicio)) throw new Error("Revisa las franjas horarias.");
    const { data: services, error: servicesError } = await admin.from("mentoria_servicios").select("id").order("orden").order("created_at");
    if (servicesError || !services?.some((service) => service.id === id)) throw new Error("No se ha encontrado el servicio.");
    const serviceIds = services.map((service) => service.id);
    const isNewService = body.sync === false && serviceIds.length > 1;
    let sharedWindows = windows;
    if (isNewService) {
      const sourceId = serviceIds.find((serviceId) => serviceId !== id)!;
      const { data: sourceWindows, error: sourceError } = await admin.from("mentoria_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo").eq("servicio_id", sourceId).eq("activo", true);
      if (sourceError) throw sourceError;
      sharedWindows = sourceWindows ?? [];
      const { error: deletionError } = await admin.from("mentoria_disponibilidad").delete().eq("servicio_id", id);
      if (deletionError) throw deletionError;
      if (sharedWindows.length > 0) {
        const { error: insertError } = await admin.from("mentoria_disponibilidad").insert(sharedWindows.map((item) => ({ ...item, servicio_id: id })));
        if (insertError) throw insertError;
      }
    } else {
      const { error: deletionError } = await admin.from("mentoria_disponibilidad").delete().in("servicio_id", serviceIds);
      if (deletionError) throw deletionError;
      if (sharedWindows.length > 0) {
        const { error: insertError } = await admin.from("mentoria_disponibilidad").insert(serviceIds.flatMap((serviceId) => sharedWindows.map((item) => ({ ...item, servicio_id: serviceId }))));
        if (insertError) throw insertError;
      }
    }
    const { data: savedWindows, error: savedWindowsError } = await admin.from("mentoria_disponibilidad").select("servicio_id, dia_semana, hora_inicio, hora_fin, activo").in("servicio_id", serviceIds);
    if (savedWindowsError) throw savedWindowsError;
    return NextResponse.json({ data: savedWindows ?? [] });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido guardar la disponibilidad." }, { status: 400 });
  }
}
