import DailyClassroom from "@/components/DailyClassroomLive";
import { requireAdmin } from "@/lib/admin-guard";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Intentionally outside /admin: the host gets the whole screen for the call. */
export default async function OpenRoomHostPage({ params }: { params: Promise<{ id: string }> }) {
  const { admin } = await requireAdmin();
  const { id } = await params;
  const { data: room } = await admin.from("directos_abiertos").select("titulo").eq("id", id).maybeSingle();
  if (!room) notFound();
  return <DailyClassroom meetingEndpoint={`/api/admin/salas/${id}`} closeEndpoint={`/api/admin/salas/${id}`} backHref="/admin/directos" roomLabel={room.titulo} />;
}
