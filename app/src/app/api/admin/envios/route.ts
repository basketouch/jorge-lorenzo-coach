import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";

/**
 * Últimos 50 correos enviados por el código de la web (tabla email_envios). Solo administradores.
 * Con ?estado=fallido se ven solo los que han fallado, por ejemplo un acceso tras compra que no salió.
 */
export async function GET(req: Request) {
  const { admin } = await requireAdmin();
  const estado = new URL(req.url).searchParams.get("estado");

  let consulta = admin
    .from("email_envios")
    .select("created_at, tipo, proveedor, destinatario, asunto, estado, error")
    .order("created_at", { ascending: false })
    .limit(50);
  if (estado === "fallido" || estado === "enviado") consulta = consulta.eq("estado", estado);

  const { data, error } = await consulta;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ envios: data });
}
