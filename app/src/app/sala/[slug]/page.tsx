import GuestRoomAccess from "./GuestRoomAccess";
import { createAdminClient } from "@/lib/supabase-admin";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicRoomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{8,80}$/.test(slug)) notFound();
  const admin = createAdminClient();
  const { data: room } = await admin
    .from("directos_abiertos")
    .select("slug, titulo, descripcion, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado")
    .eq("slug", slug)
    .maybeSingle();
  if (!room) notFound();
  return <GuestRoomAccess room={room} />;
}
