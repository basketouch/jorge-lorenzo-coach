import {cookies} from "next/headers";
import {createAdminClient} from "@/lib/supabase-admin";

export async function openingAccess(slug:string){
  const db=createAdminClient();
  const {data:plan,error}=await db.from("course_openings").select("phase,priority_at,general_at,ready").eq("slug",slug).maybeSingle();
  if(error)throw Error("No se pudo verificar la apertura");
  if(!plan)return {allowed:true,priority:false};
  const now=Date.now();
  if(plan.phase==="general"&&plan.ready&&now>=Date.parse(plan.general_at))return {allowed:true,priority:false};
  if(plan.phase!=="priority"||!plan.ready||now>=Date.parse(plan.general_at)||now<Date.parse(plan.priority_at))return {allowed:false,priority:true};
  const token=(await cookies()).get("inv_"+slug)?.value;
  if(!token||!/^[a-f0-9-]{36}$/.test(token))return {allowed:false,priority:true};
  const {data}=await db.from("course_invitations").select("email").eq("slug",slug).eq("token",token).maybeSingle();
  return {allowed:Boolean(data?.email),priority:true,invitation:data?.email?token:undefined,email:data?.email as string|undefined};
}
