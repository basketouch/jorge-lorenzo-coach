import "server-only";
import {createAdminClient} from "@/lib/supabase-admin";

// Never trust an identifier or code supplied by the browser. A retained code
// cannot be retrieved after a refund, and re-enrolment reuses the same one.
export async function scoutingCutCode(userId:string){
 const db=createAdminClient();
 const {data:enrolled}=await db.from("compras").select("user_id").eq("user_id",userId).eq("curso_id",6).limit(1);
 if(!enrolled?.length)return null;
 const {data}=await db.from("scouting_cut_codes").select("code").eq("user_id",userId).maybeSingle();
 return data?.code as string|undefined;
}
