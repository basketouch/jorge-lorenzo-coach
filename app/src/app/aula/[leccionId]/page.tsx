import { notFound } from "next/navigation";
import DailyClassroom from "@/components/DailyClassroomLive";

export default async function AulaVirtual({ params }: { params: Promise<{ leccionId: string }> }) {
  const { leccionId } = await params;
  if (!/^\d+$/.test(leccionId)) notFound();

  return (
    <DailyClassroom meetingEndpoint={`/api/daily/meeting/${leccionId}`} backHref="/cuenta" />
  );
}
