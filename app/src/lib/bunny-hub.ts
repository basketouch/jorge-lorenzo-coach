import {uuid} from "./bunny-upload";
import {createAdminClient} from "./supabase-admin";

type Destination={id:string;preset?:{analysis?:boolean;email:string;url:string;replace:boolean};language?:string;editable?:boolean};
export function isVideoOwner(user:{email?:string;email_confirmed_at?:string}){
  return !!user.email_confirmed_at && user.email?.toLowerCase()==="jorgelorenzo13@gmail.com";
}
async function hub(url?:string){
  const key=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!key)throw Error("Hub unavailable");
  const res=await fetch("https://hub.basketouch.com/api/communications/video-destinations",{
    method:url?"POST":"GET",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:url?JSON.stringify({url}):undefined,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)
  });
  if(!res.ok)throw Error("Invalid destination");
  return res.json();
}
export async function videoDestinations(){
  const data=await hub();
  if(!Array.isArray(data.emails)||!Array.isArray(data.campaigns))throw Error("Hub unavailable");
  return data as {emails:Destination[];campaigns:Destination[]};
}

export async function validateRequest(input:{request:string;growth:string;email:string;replace:boolean;url:string}){
  const {request,growth,email,replace,url}=input;
  if(typeof request!=="string"||!uuid.test(request)||typeof growth!=="string"||typeof email!=="string"||
    (!growth&&!email)||typeof replace!=="boolean")throw Error("Invalid request");
  const {campaigns,emails}=await videoDestinations();
  const draft=emails.find(d=>d.id+":"+d.language===email);
  if((growth&&!campaigns.some(c=>c.id===growth))||(email&&!draft)||
    (replace&&(!draft?.editable||typeof url!=="string"||!url.startsWith("https://"))))throw Error("Invalid selection");
  const preset=campaigns.find(c=>c.id===growth)?.preset;
  const analysis=!!(replace&&preset?.analysis&&preset.replace&&preset.email===email&&preset.url===url);
  return {analysis,id:request,growth_id:growth||null,email_id:draft?.id||null,language:draft?.language||"es",
    target_url:replace?(await hub(url)).url:null};
}

export async function queueVideo(video_id:string,request:Awaited<ReturnType<typeof validateRequest>>,upload=false){
  const {analysis,...row}=request;
  await createAdminClient().from("bunny_hub_requests").upsert({...row,video_id,analysis_upload:upload&&analysis},
    {onConflict:"id",ignoreDuplicates:true}).throwOnError();
}
