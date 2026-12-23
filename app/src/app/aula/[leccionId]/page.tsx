import { createClient } from "@/lib/supabase-server";
import { notFound, redirect } from "next/navigation";
import DailyClassroom from "@/components/DailyClassroomLive";

export default async function AulaVirtual({ params }: { params: Promise<{ leccionId: string }> }) {
  const { leccionId } = await params;
  if (!/^\d+$/.test(leccionId)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?redirect=/aula/${leccionId}`);

  return (
    <DailyClassroom meetingEndpoint={`/api/daily/meeting/${leccionId}`} backHref="/cuenta" />
  );
}
