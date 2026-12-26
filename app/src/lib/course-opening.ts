import {paidMember} from "./skool-paid";
import {cookies} from "next/headers";
import {createAdminClient} from "@/lib/supabase-admin";

export async function openingAccess(slug:string):Promise<{priority:boolean;allowed:boolean;invitation?:string;email?:string;capacity?:number;priorityCapacity?:number;amount?:number}>{
  const db=createAdminClient();
  const {data:plan,error}=await db.from("course_openings").select("phase,priority_at,general_at,ready,capacity,priority_capacity,general_cents").eq("slug",slug).maybeSingle();
  if(error)throw Error("No se pudo verificar la apertura");
  if(!plan)return {allowed:true,priority:false};
  const quota={capacity:plan.capacity,priorityCapacity:plan.priority_capacity,amount:plan.general_cents};
  const now=Date.now();
  if(plan.phase==="general"&&plan.ready&&now>=Date.parse(plan.general_at))return {...quota,allowed:true,priority:false};
  if(plan.phase!=="priority"||!plan.ready||now>=Date.parse(plan.general_at)||now<Date.parse(plan.priority_at))return {allowed:false,priority:true};
  const token=(await cookies()).get("inv_"+slug)?.value;
  if(!token||!/^[a-f0-9-]{36}$/.test(token))return {allowed:false,priority:true};
  const {data}=await db.from("course_invitations").select("email,skool_only").eq("slug",slug).eq("token",token).maybeSingle();
  if(data?.skool_only && !await paidMember(data.email).catch(()=>false)) return {allowed:false,priority:true};
  return {...quota,allowed:Boolean(data?.email),priority:true,invitation:data?.email?token:undefined,email:data?.email as string|undefined};
}
