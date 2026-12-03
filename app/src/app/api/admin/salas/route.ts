import { hashRoomPassword, roomSlug } from "@/lib/open-live-room";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function getAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  const isOwner = Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID;
  return profile?.is_admin === true || isOwner ? { user, admin } : null;
}

export async function POST(request: NextRequest) {
  const access = await getAdmin();
  if (!access) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  try {
    const body = await request.json() as Record<string, unknown>;
    const titulo = typeof body.titulo === "string" ? body.titulo.trim() : "";
    const descripcion = typeof body.descripcion === "string" ? body.descripcion.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const tipo = body.tipo === "programada" ? "programada" : "abierta";
    const fechaInicio = typeof body.fecha_inicio === "string" && body.fecha_inicio ? new Date(body.fecha_inicio) : null;
    const duracion = Number(body.duracion_minutos);
    const accesoPrevio = Number(body.acceso_previo_minutos);

    if (titulo.length < 3 || titulo.length > 120) throw new Error("Escribe un título de entre 3 y 120 caracteres.");
    if (password.length < 6 || password.length > 128) throw new Error("La contraseña debe tener entre 6 y 128 caracteres.");
    if (!Number.isInteger(accesoPrevio) || accesoPrevio < 0 || accesoPrevio > 180) throw new Error("El acceso previo debe estar entre 0 y 180 minutos.");
    if (tipo === "programada" && (!fechaInicio || Number.isNaN(fechaInicio.getTime()) || !Number.isInteger(duracion) || duracion < 15 || duracion > 480)) {
      throw new Error("Indica una fecha y una duración de entre 15 y 480 minutos.");
    }

    const slug = roomSlug(titulo);
    const { data, error } = await access.admin
      .from("directos_abiertos")
      .insert({
        slug,
        titulo,
        descripcion: descripcion || null,
        password_hash: hashRoomPassword(password),
        fecha_inicio: tipo === "programada" ? fechaInicio!.toISOString() : null,
        duracion_minutos: tipo === "programada" ? duracion : null,
        acceso_previo_minutos: accesoPrevio,
        estado: tipo,
        daily_room_name: roomSlug("sala"),
        created_by: access.user.id,
      })
      .select("id, slug, titulo, descripcion, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado, created_at, updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido crear la sala." }, { status: 400 });
  }
}
