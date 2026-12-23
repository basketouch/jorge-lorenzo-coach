import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";
import { validLanding } from "@/lib/curso-landing";

async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const admin = createAdminClient();
  const { data } = await admin.from("usuarios").select("is_admin").eq("id", user.id).single();
  return !!data?.is_admin;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdmin()) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const body = await req.json();
  const admin = createAdminClient();
  if ("landing_config" in body && !validLanding(body.landing_config)) return NextResponse.json({ error: "Contenido de ficha comercial no válido." }, { status: 400 });

  // Solo permitir campos seguros
  const allowed = [
    "stripe_price_id", "precio", "titulo", "slug", "descripcion", "activo", "portada_url", "en_venta",
    "descripcion_larga", "duracion_texto", "para_quien", "lo_que_trabajamos", "videos_preview",
    "skool_precio", "skool_precio_original", "skool_url", "web_precio", "web_precio_original",
    "fecha_apertura_texto", "fecha_apertura", "fecha_cierre", "landing_config",
  ];
  const patch = Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k)));

  const { data, error } = await admin
    .from("cursos")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, data });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdmin()) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const admin = createAdminClient();

  const { count } = await admin
    .from("compras")
    .select("*", { count: "exact", head: true })
    .eq("curso_id", id);

  if (count && count > 0) {
    return NextResponse.json({
      error: `Este curso tiene ${count} compra(s) registrada(s) y no se puede eliminar. Márcalo como inactivo en su lugar.`,
    }, { status: 409 });
  }

  const { error } = await admin.from("cursos").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
