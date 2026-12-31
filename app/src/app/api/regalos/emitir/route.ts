import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
import {giftEmailKey,giftRequestAllowed} from "@/lib/course-gifts";
import {newGiftToken,giftShareUrl,normalizedGiftEmail,recipientEmailDigest,validatePersonalization} from "@/lib/course-gift-token";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
  const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  if(!giftRequestAllowed(req.headers.get("origin"),req.nextUrl.origin))return response({error:"Solicitud no válida."},403);
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user?.email_confirmed_at)return response({error:"Inicia sesión con un correo confirmado."},401);
  const key=giftEmailKey();
  if(!key)return response({error:"Servicio temporalmente no disponible."},503);
  let body;
  try {const raw=await req.text();if(raw.length>2048)return response({error:"Solicitud no válida."},400);body=JSON.parse(raw);}
  catch{return response({error:"Solicitud no válida."},400);}
  if(!body||typeof body!=="object")return response({error:"Solicitud no válida."},400);
  const clean=validatePersonalization(body.name,body.dedication);
  const email=normalizedGiftEmail(body.email);
  const emailHash=email&&recipientEmailDigest(body.giftId,email,key);
  if(!clean||!emailHash)return response({error:"Completa el nombre, el mensaje y el correo del destinatario."},400);
  const token=newGiftToken();
  let url:string;try{url=giftShareUrl(token.token);}catch{return response({error:"Servicio temporalmente no disponible."},503);}
  const {data,error}=await createAdminClient().rpc("issue_course_gift",{
    p_gift_id:body.giftId,p_buyer_id:user.id,p_token_hash:token.tokenHash,p_email_hash:emailHash,
    p_email_key_version:1,p_recipient_name:clean.name,p_dedication:clean.dedication,
  });
  if(error||!data)return response({error:"No se pudo emitir el regalo."},409);
  return response({url});
}
