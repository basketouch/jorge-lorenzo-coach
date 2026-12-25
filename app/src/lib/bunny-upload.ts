import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase-admin";

export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function streamConfig() {
  const library = process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID?.trim();
  const key = process.env.BUNNY_STREAM_API_KEY?.trim();
  if (!library || !/^\d+$/.test(library) || !key) throw Error("Bunny configuration unavailable");
  return {library,key};
}
async function bunny(path:string, title?:string,collectionId?:string) {
  const {library,key} = streamConfig();
  const res = await fetch("https://video.bunnycdn.com/library/"+library+"/videos"+path,{
    method:title ? "POST":"GET", headers:{AccessKey:key,Accept:"application/json","Content-Type":"application/json"},
    body:title ? JSON.stringify({title,collectionId}):undefined, cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)
  });
  if (!res.ok) throw Error("Bunny request failed");
  return res.json();
}
export async function beginUpload(title:string,purpose:string,owner:string,collectionId?:string) {
  if(collectionId&&!uuid.test(collectionId))throw Error("Invalid folder");
  const {library,key} = streamConfig();
  const {guid:id} = await bunny("",title,collectionId||undefined);
  if (!uuid.test(id)) throw Error("Invalid Bunny ID");
  await createAdminClient().from("bunny_uploads").insert({
    video_id:id,library_id:library,title,purpose,created_by:owner
  }).throwOnError();
  const expires = String(Math.floor(Date.now()/1000)+86400);
  const signature = createHash("sha256").update(library+key+expires+id).digest("hex");
  return {id,headers:{LibraryId:library,VideoId:id,AuthorizationExpire:expires,AuthorizationSignature:signature}};
}
export async function checkVideo(id:string) {
  if (!uuid.test(id)) throw Error("Invalid ID");
  const {library} = streamConfig();
  const db=createAdminClient();
  const {data:row}=await db.from("bunny_uploads").select("purpose,ready_at")
    .eq("video_id",id).eq("library_id",library).single().throwOnError();
  const video=await bunny("/"+id);
  if (video.guid!==id) throw Error("Invalid Bunny response");
  const ready=isBunnyPlayable(video);
  if (ready && !row.ready_at) {
    await db.from("bunny_uploads").update({ready_at:new Date().toISOString()})
      .eq("video_id",id).is("ready_at",null).throwOnError();
  }
  return {id,library,purpose:row.purpose,ready,failed:[5,8].includes(video.status),progress:video.encodeProgress};
}

// Status 4 can persist after encoding. Require an actual rendition at 100%.
export function isBunnyPlayable(video: {
  status:number; length:number; encodeProgress:number; availableResolutions?:string;
}) {
  if (!Number.isFinite(video.length) || video.length <= 0 || video.encodeProgress !== 100) return false;
  return video.status === 3 || (video.status === 4 &&
    typeof video.availableResolutions === "string" &&
    video.availableResolutions.split(",").some(r => /^[1-9][0-9]*p$/.test(r.trim())));
}
