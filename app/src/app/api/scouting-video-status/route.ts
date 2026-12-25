import {checkVideo,streamConfig} from "@/lib/bunny-upload";
import {createAdminClient} from "@/lib/supabase-admin";

// Hub can check only the latest upload explicitly assigned to this campaign.
export async function POST(request:Request) {
  const secret=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if (!secret || request.headers.get("authorization")!=="Bearer "+secret)
    return Response.json({ready:false},{status:403});
  const {data}=await createAdminClient().from("bunny_uploads").select("video_id")
    .eq("library_id",streamConfig().library).eq("purpose","scouting-example")
    .order("created_at",{ascending:false}).limit(1).maybeSingle().throwOnError();
  if (!data) return Response.json({ready:false});
  const video=await checkVideo(data.video_id);
  return Response.json({ready:video.ready,id:video.id});
}
