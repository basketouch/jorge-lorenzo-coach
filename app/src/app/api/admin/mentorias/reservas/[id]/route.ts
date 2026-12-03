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

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const { id } = await params;
    const body = await request.json() as { estado?: string; nota_interna?: string };
    const patch: Record<string, string | null> = { updated_at: new Date().toISOString() };
    if (body.estado !== undefined) {
      if (!['confirmada', 'cancelada', 'realizada', 'no_asistio'].includes(body.estado)) throw new Error("Estado de reserva no válido.");
      patch.estado = body.estado;
    }
    if (body.nota_interna !== undefined) patch.nota_interna = body.nota_interna.trim().slice(0, 1_000) || null;
    const { data, error } = await admin.from("mentoria_reservas").update(patch).eq("id", id).select("id, estado, nota_interna").single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido actualizar la reserva." }, { status: 400 });
  }
}
