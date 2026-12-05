import { madridDateTimeToUtc } from "@/lib/mentoria";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

async function adminForRequest() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const admin = createAdminClient();
  const { data: profile } = await admin.from("usuarios").select("is_admin").eq("id", user.id).maybeSingle();
  return profile?.is_admin || (Boolean(process.env.ADMIN_USER_ID) && user.id === process.env.ADMIN_USER_ID) ? admin : null;
}

export async function POST(request: NextRequest) {
  const admin = await adminForRequest();
  if (!admin) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  try {
    const body = await request.json() as { inicioFecha?: string; inicioHora?: string; finFecha?: string; finHora?: string; motivo?: string };
    const isDate = (value: string | undefined) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
    const isTime = (value: string | undefined) => Boolean(value && /^\d{2}:\d{2}$/.test(value));
    if (!isDate(body.inicioFecha) || !isTime(body.inicioHora) || !isDate(body.finFecha) || !isTime(body.finHora)) throw new Error("Indica el inicio y el final del bloqueo.");
    const inicio = madridDateTimeToUtc(body.inicioFecha!, body.inicioHora!);
    const fin = madridDateTimeToUtc(body.finFecha!, body.finHora!);
    if (fin <= inicio) throw new Error("El final debe ser posterior al inicio.");
    const { data, error } = await admin.from("mentoria_bloqueos").insert({ inicio: inicio.toISOString(), fin: fin.toISOString(), motivo: body.motivo?.trim().slice(0, 160) || null }).select("id, inicio, fin, motivo").single();
    if (error) throw error;
    return NextResponse.json({ data });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "No se ha podido bloquear la fecha." }, { status: 400 });
  }
}
