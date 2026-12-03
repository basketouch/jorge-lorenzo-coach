import DailyClassroom from "@/components/DailyClassroomLive";
import { createAdminClient } from "@/lib/supabase-admin";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicRoomClassroom({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const { data: room } = await admin.from("directos_abiertos").select("titulo").eq("slug", slug).maybeSingle();
  if (!room) notFound();
  return <DailyClassroom meetingEndpoint={`/api/daily/open/${slug}`} backHref={`/sala/${slug}`} roomLabel={room.titulo} />;
}
