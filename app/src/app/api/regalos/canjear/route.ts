import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
import {giftEmailKey,giftRequestAllowed} from "@/lib/course-gifts";
import {giftTokenDigest,recipientEmailDigest} from "@/lib/course-gift-token";
import {dispatchGiftEnrollment,giftHubReady} from "@/lib/gift-recipient-outbox";
import {SCOUTING_ID,SCOUTING_SLUG} from "@/lib/scouting-payment-links";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
  const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  const invalid=()=>response({error:"El regalo no está disponible para esta cuenta."},409);
  if(!giftRequestAllowed(req.headers.get("origin"),req.nextUrl.origin))return response({error:"Solicitud no válida."},403);
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user?.email_confirmed_at||!user.email)return response({error:"Inicia sesión con un correo confirmado."},401);
  const key=giftEmailKey();
  if(!key)return response({error:"Servicio temporalmente no disponible."},503);
  let hash;
  try{const raw=await req.text();if(raw.length>512)return invalid();hash=giftTokenDigest(JSON.parse(raw)?.token);}
  catch{return invalid();}
  if(!hash)return invalid();
  const db=createAdminClient();
  const {data:gift,error:lookupError}=await db.from("course_gifts").select("id,email_key_version").eq("token_hash",hash).maybeSingle();
  if(lookupError)return response({error:"Servicio temporalmente no disponible."},503);
  if(!gift||gift.email_key_version!==1)return invalid();
  const emailHash=recipientEmailDigest(gift.id,user.email,key);
  if(!emailHash)return invalid();
  const {data,error}=await db.rpc("claim_course_gift",{p_token_hash:hash,p_email_hash:emailHash,p_email_key_version:1,p_recipient_id:user.id});
  if(error)return response({error:"Servicio temporalmente no disponible."},503);
  if(!data||data.course_id!==SCOUTING_ID)return invalid();
  if(giftHubReady())await dispatchGiftEnrollment(db,data.gift_id).catch(()=>false);
  return response({name:data.recipient_name,dedication:data.dedication,courseUrl:"/ver/"+SCOUTING_SLUG});
}
