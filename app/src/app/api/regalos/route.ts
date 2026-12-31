import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase-server";
import {createAdminClient} from "@/lib/supabase-admin";
export const dynamic="force-dynamic";
export async function GET(){
  const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user?.email_confirmed_at)return response({error:"Inicia sesión con un correo confirmado."},401);
  const {data,error}=await createAdminClient().from("course_gifts").select("id,state,recipient_name").eq("buyer_user_id",user.id).order("created_at",{ascending:false});
  if(error)return response({error:"No se pudieron consultar tus regalos."},503);
  return response({gifts:(data??[]).map(g=>({id:g.id,state:g.state==="redeemed"?"claimed":g.state,recipientName:g.recipient_name}))});
}
