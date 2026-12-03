import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { buscarEntidad } from "@/lib/entidad-origen";

// Asigna o quita una entidad de origen a un alumno desde el panel (origen «manual», sin fecha de aviso).
export async function POST(req: NextRequest) {
  const { admin } = await requireAdmin();
  const { userId, entidad, action } = await req.json();
  if (typeof userId !== "string" || !buscarEntidad(entidad)) {
    return NextResponse.json({ error: "Datos no válidos" }, { status: 400 });
  }

  if (action === "grant") {
    // Si ya viene de una compra, no se pisa (se conserva el origen y la fecha de aviso).
    const { error } = await admin
      .from("usuario_entidad")
      .upsert({ user_id: userId, entidad, origen: "manual" }, { onConflict: "user_id,entidad", ignoreDuplicates: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await admin.from("usuario_entidad").delete().eq("user_id", userId).eq("entidad", entidad);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
