import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
import {SCOUTING_ID} from "@/lib/scouting-payment-links";

const reply=(state:string,status=200)=>Response.json({state},{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
  if(req.headers.get("origin")!==new URL(req.url).origin)return reply("denied",403);
  const {action}=await req.json().catch(()=>({}))||{};
  if(!["inspect","buy","renew"].includes(action))return reply("denied",400);
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user?.email_confirmed_at||!user.email)return reply("denied",403);
  const {data:access}=await client.rpc("tiene_acceso",{p_curso_id:SCOUTING_ID});
  if(!access)return reply("denied",403);
  const {data,error}=await createAdminClient().from("compras").select("user_id")
    .eq("user_id",user.id).eq("curso_id",SCOUTING_ID).limit(1);
  if(error)return reply("retry",503);
  if(!data?.length)return reply("review");
  const secret=process.env.SCOUTING_CUT_SECRET?.trim();
  if(!secret)return reply("pending");
  try{
    const r=await fetch("https://zezvxjrjpufvpqneafhr.supabase.co/functions/v1/scouting-benefit",{
      method:"POST",cache:"no-store",redirect:"error",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},
      body:JSON.stringify({action,student:user.id,email:user.email.trim().toLowerCase()}),signal:AbortSignal.timeout(55000)});
    if(!r.ok)return reply("retry",503);
    const result=await r.json();
    if(result.state==="checkout"&&!/^https:\/\/cutsports\.app\/pricing\/\?_ptxn=txn_[a-z0-9]{26}$/.test(result.url))return reply("review");
    return Response.json(result,{headers:{"Cache-Control":"private, no-store"}});
  }catch{return reply("retry",503)}
}
