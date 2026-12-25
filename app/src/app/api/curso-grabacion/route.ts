import {isBunnyPlayable} from "@/lib/bunny-upload";
import { createAdminClient } from "@/lib/supabase-admin";

// Hub asks about a lesson, never a caller-supplied Bunny URL or video.
export async function POST(request: Request) {
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret)
    return Response.json({ready:false}, {status:403});
  const lesson = Number(new URL(request.url).searchParams.get("lesson"));
  if (![222,223,224].includes(lesson)) return Response.json({ready:false},{status:400});
  const key = process.env.BUNNY_STREAM_API_KEY;
  const library = process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID;
  if (!key || !library) return Response.json({ready:false},{status:503});
  const db = createAdminClient();
  const {data} = await db.from("lecciones_curso").select("video_id,modulos!inner(curso_id)")
    .eq("modulos.curso_id",6).eq("id",lesson).single().throwOnError();
  const id = data?.video_id;
  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return Response.json({ready:false});
  const res = await fetch("https://video.bunnycdn.com/library/"+library+"/videos/"+id,{
    headers:{AccessKey:key,Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000),
  });
  if (!res.ok) return Response.json({ready:false},{status:503});
  const video = await res.json();
  return Response.json({ready:video.guid===id && isBunnyPlayable(video)});
}
