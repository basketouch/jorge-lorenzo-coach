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
    const body = await request.json() as { titulo?: string; descripcion?: string; duracion_minutos?: number; descanso_minutos?: number; acceso?: string; curso_id?: number | null; activo?: boolean; precio_cents?: number | null; stripe_price_id?: string | null; temas_titulo?: string; temas?: string[]; temas_cierre?: string; orden?: number };
    const patch: Record<string, string | string[] | number | boolean | null> = { updated_at: new Date().toISOString() };
    if (typeof body.titulo === "string") {
      const title = body.titulo.trim();
      if (title.length < 3 || title.length > 120) throw new Error("El servicio necesita un nombre de entre 3 y 120 caracteres.");
      patch.titulo = title;
    }
    if (typeof body.descripcion === "string") patch.descripcion = body.descripcion.trim() || null;
    if (body.duracion_minutos !== undefined) { const value = Number(body.duracion_minutos); if (!Number.isInteger(value) || value < 15 || value > 240) throw new Error("La duración debe estar entre 15 y 240 minutos."); patch.duracion_minutos = value; }
    if (body.descanso_minutos !== undefined) { const value = Number(body.descanso_minutos); if (!Number.isInteger(value) || value < 0 || value > 120) throw new Error("El descanso debe estar entre 0 y 120 minutos."); patch.descanso_minutos = value; }
    if (body.acceso !== undefined) patch.acceso = body.acceso === "alumnos" ? "alumnos" : "publico";
    if (body.curso_id !== undefined) patch.curso_id = body.curso_id ? Number(body.curso_id) : null;
    if (body.precio_cents !== undefined) patch.precio_cents = body.precio_cents ? Number(body.precio_cents) : null;
    if (body.stripe_price_id !== undefined) patch.stripe_price_id = body.stripe_price_id?.trim() || null;
    if (body.temas_titulo !== undefined) patch.temas_titulo = body.temas_titulo.trim().slice(0, 80) || null;
    if (body.temas_cierre !== undefined) patch.temas_cierre = body.temas_cierre.trim().slice(0, 280) || null;
    if (body.temas !== undefined) {
      if (!Array.isArray(body.temas)) throw new Error("Los temas deben ser una lista.");
      const topics = body.temas.map((topic) => String(topic).trim()).filter(Boolean).slice(0, 8);
      if (topics.some((topic) => topic.length > 140)) throw new Error("Cada tema puede tener hasta 140 caracteres.");
      patch.temas = topics;
    }
    if (body.orden !== undefined) {
      const order = Number(body.orden);
      if (!Number.isInteger(order) || order < 1) throw new Error("El orden debe ser un número positivo.");
      patch.orden = order;
    }
    if (typeof body.activo === "boolean") patch.activo = body.activo;
    const { data: previous, error: previousError } = await admin.from("mentoria_servicios").select("precio_cents, stripe_price_id").eq("id", id).single();
    if (previousError || !previous) throw new Error("No se ha encontrado el servicio.");
    const nextPrice = patch.precio_cents === undefined ? previous.precio_cents : patch.precio_cents;
    const nextStripeId = patch.stripe_price_id === undefined ? previous.stripe_price_id : patch.stripe_price_id;
    if ((nextPrice && !nextStripeId) || (!nextPrice && nextStripeId)) throw new Error("Para cobrar, indica el precio y el Price ID de Stripe.");
    if (nextPrice && (!Number.isInteger(Number(nextPrice)) || Number(nextPrice) < 50)) throw new Error("El precio debe ser de al menos 0,50 €.");
    const { data, error } = await admin.from("mentoria_servicios").update(patch).eq("id", id).select().single();
    if (error) throw error;
    if (data.acceso === "alumnos" && !data.curso_id) throw new Error("Un servicio solo para alumnos necesita un curso asociado.");
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido actualizar el servicio." }, { status: 400 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const { id } = await params;
    const { count, error: countError } = await admin.from("mentoria_reservas").select("id", { count: "exact", head: true }).eq("servicio_id", id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) return NextResponse.json({ error: "Este servicio ya tiene reservas o histórico. Paúsalo para que deje de mostrarse." }, { status: 409 });
    const { error } = await admin.from("mentoria_servicios").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido eliminar el servicio." }, { status: 400 });
  }
}
