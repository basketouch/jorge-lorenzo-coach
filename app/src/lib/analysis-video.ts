import {createAdminClient} from "@/lib/supabase-admin";

export async function analysisVideoId(preview=false,selected?:string) {
  const library=process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID || "667464";
  const query=createAdminClient().from("bunny_uploads").select("video_id")
    .eq("library_id",library).eq("purpose","scouting-example").not("ready_at","is",null);
  if (!preview) query.not("published_at","is",null);
  if (preview && selected) {
    if (!/^[a-f0-9-]{36}$/i.test(selected)) return null;
    query.filter("video_id","eq",selected);
  }
  const {data}=await query.order(preview?"created_at":"published_at",{ascending:false}).limit(1).maybeSingle();
  if (data) return data.video_id as string;
  if (preview && selected) return null;
  const id = process.env.SCOUTING_ANALYSIS_VIDEO_ID?.trim();
  return id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : null;
}
