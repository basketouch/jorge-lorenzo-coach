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
    const body = await request.json() as { titulo?: string; descripcion?: string; duracion_minutos?: number; descanso_minutos?: number; acceso?: string; curso_id?: number | null };
    const titulo = body.titulo?.trim() || "";
    const duracion = Number(body.duracion_minutos);
    const descanso = Number(body.descanso_minutos ?? 15);
    const acceso = body.acceso === "alumnos" ? "alumnos" : "publico";
    const cursoId = body.curso_id ? Number(body.curso_id) : null;
    if (titulo.length < 3 || titulo.length > 120) throw new Error("El servicio necesita un nombre de entre 3 y 120 caracteres.");
    if (!Number.isInteger(duracion) || duracion < 15 || duracion > 240) throw new Error("La duración debe estar entre 15 y 240 minutos.");
    if (!Number.isInteger(descanso) || descanso < 0 || descanso > 120) throw new Error("El descanso debe estar entre 0 y 120 minutos.");
    if (acceso === "alumnos" && !cursoId) throw new Error("Elige el curso cuyos alumnos podrán reservar.");
    const base = slugify(titulo) || "mentoria";
    const { data: existing } = await admin.from("mentoria_servicios").select("slug").ilike("slug", `${base}%`);
    const existingSlugs = new Set((existing ?? []).map((item) => item.slug));
    let slug = base;
    let sequence = 2;
    while (existingSlugs.has(slug)) { slug = `${base}-${sequence}`; sequence += 1; }
    const { data, error } = await admin.from("mentoria_servicios").insert({
      slug, titulo, descripcion: body.descripcion?.trim() || null, duracion_minutos: duracion,
      descanso_minutos: descanso, acceso, curso_id: cursoId, activo: true,
    }).select().single();
    if (error) throw error;
    return NextResponse.json({ data }, { status: 201 });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido crear el servicio." }, { status: 400 });
  }
}
