import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";

async function adminForRequest() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  const configuredOwner = Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID;
  return profile?.is_admin || configuredOwner ? admin : null;
}

function slugify(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 72);
}

export async function POST(request: NextRequest) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const body = await request.json() as { titulo?: string; descripcion?: string; duracion_minutos?: number; descanso_minutos?: number; acceso?: string; curso_id?: number | null; precio_cents?: number | null; stripe_price_id?: string | null; temas_titulo?: string; temas?: string[]; temas_cierre?: string; orden?: number };
    const titulo = body.titulo?.trim() || "";
    const duracion = Number(body.duracion_minutos);
    const descanso = Number(body.descanso_minutos ?? 15);
    const acceso = body.acceso === "alumnos" ? "alumnos" : "publico";
    const cursoId = body.curso_id ? Number(body.curso_id) : null;
    const priceCents = body.precio_cents ? Number(body.precio_cents) : null;
    const stripePriceId = body.stripe_price_id?.trim() || null;
    const { data: latestService } = await admin.from("mentoria_servicios").select("orden").order("orden", { ascending: false }).limit(1).maybeSingle();
    const order = Number.isInteger(Number(body.orden)) && Number(body.orden) > 0 ? Number(body.orden) : (latestService?.orden ?? 0) + 1;
    const topics = Array.isArray(body.temas) ? body.temas.map((topic) => String(topic).trim()).filter(Boolean).slice(0, 8) : [];
    if (topics.some((topic) => topic.length > 140)) throw new Error("Cada tema puede tener hasta 140 caracteres.");
    if (titulo.length < 3 || titulo.length > 120) throw new Error("El servicio necesita un nombre de entre 3 y 120 caracteres.");
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 240) throw new Error("La duración debe estar entre 15 y 240 minutos.");
    if (!Number.isInteger(descanso) || descanso < 0 || descanso > 120) throw new Error("El descanso debe estar entre 0 y 120 minutos.");
    if (acceso === "alumnos" && !cursoId) throw new Error("Elige el curso cuyos alumnos podrán reservar.");
    if ((priceCents && !stripePriceId) || (!priceCents && stripePriceId)) throw new Error("Para cobrar, indica el precio y el Price ID de Stripe.");
    if (priceCents && (!Number.isInteger(priceCents) || priceCents < 50)) throw new Error("El precio debe ser de al menos 0,50 €.");
    const base = slugify(titulo) || "mentoria";
    const { data: existing } = await admin.from("mentoria_servicios").select("slug").ilike("slug", `${base}%`);
    const existingSlugs = new Set((existing ?? []).map((item) => item.slug));
    let slug = base;
    let sequence = 2;
    while (existingSlugs.has(slug)) { slug = `${base}-${sequence}`; sequence += 1; }
    const { data, error } = await admin.from("mentoria_servicios").insert({
      slug, titulo, descripcion: body.descripcion?.trim() || null, duracion_minutos: duracion,
      descanso_minutos: descanso, acceso, curso_id: cursoId, precio_cents: priceCents, stripe_price_id: stripePriceId,
      temas_titulo: body.temas_titulo?.trim().slice(0, 80) || null, temas: topics, temas_cierre: body.temas_cierre?.trim().slice(0, 280) || null, orden: order, activo: true,
    }).select().single();
    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido crear el servicio." }, { status: 400 });
  }
}
