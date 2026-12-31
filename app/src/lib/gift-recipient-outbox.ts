import type {SupabaseClient} from "@supabase/supabase-js";
import {randomUUID} from "node:crypto";
import {SCOUTING_ID,SCOUTING_SLUG} from "@/lib/scouting-payment-links";

export function giftHubReady(){
  return process.env.SCOUTING_GIFT_HUB_READY==="1"&&Boolean(process.env.HUB_CONTACT_EVENTS_URL&&process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET);
}

/** A paid gift creates no second sale. The outbox delivers only recipient enrolment
 * to Hub's existing transactional reminders, using current verified account identity. */
export async function dispatchGiftEnrollment(admin:SupabaseClient,giftId:string):Promise<boolean>{
  if(!giftHubReady())return false;
  const lease=randomUUID(),now=new Date();
  const {data:row,error}=await admin.from("gift_recipient_events").update({lease_token:lease,lease_until:new Date(now.getTime()+120000).toISOString()})
    .eq("gift_id",giftId).is("completed_at",null)
    .or("lease_until.is.null,lease_until.lt."+now.toISOString()).select("gift_id").maybeSingle();
  if(error)return false;
  if(!row){
    const existing=await admin.from("gift_recipient_events").select("completed_at").eq("gift_id",giftId).maybeSingle();
    return Boolean(existing.data?.completed_at);
  }
  async function update(values:Record<string,unknown>){
    const {data,error}=await admin.from("gift_recipient_events").update(values).eq("gift_id",giftId).eq("lease_token",lease).select("gift_id").maybeSingle();
    if(error||!data)throw Error("gift_outbox_update");
  }
  const done=(code:string|null)=>update({completed_at:now.toISOString(),lease_token:null,lease_until:null,last_error:code});
  try{
    const {data:gift,error:giftError}=await admin.from("course_gifts").select("state,redeemed_by,compra_id").eq("id",giftId).maybeSingle();
    if(giftError)throw Error("gift_lookup");
    if(!gift||gift.state!=="redeemed"||!gift.redeemed_by){await done("not_active");return true;}
    const {data:purchase,error:purchaseError}=await admin.from("compras").select("user_id,curso_id,stripe_session_id").eq("id",gift.compra_id).maybeSingle();
    if(purchaseError)throw Error("purchase_lookup");
    if(!purchase||purchase.curso_id!==SCOUTING_ID||purchase.user_id!==gift.redeemed_by){await done("not_active");return true;}
    const sessionId=purchase.stripe_session_id;
    // Never send sandbox records or fixture user data to even a configured live Hub.
    if(typeof sessionId!=="string"||!/^cs_live_[A-Za-z0-9_]+$/.test(sessionId)){await done("test_skipped");return true;}
    const {data:userData,error:userError}=await admin.auth.admin.getUserById(gift.redeemed_by);
    const user=userData?.user;
    if(userError||!user?.email_confirmed_at||!user.email||user.id!==gift.redeemed_by)throw Error("recipient_identity");
    // Revocation clears pending lease; recheck immediately before the outbound request.
    const {data:stillLeased,error:leaseError}=await admin.from("gift_recipient_events").select("gift_id")
      .eq("gift_id",giftId).eq("lease_token",lease).is("completed_at",null).maybeSingle();
    if(leaseError)throw Error("gift_lease_check");
    if(!stillLeased)return false;
    const eventId="gift:"+sessionId+":recipient";
    const response=await fetch(process.env.HUB_CONTACT_EVENTS_URL!,{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET},
      body:JSON.stringify({project:"jorge_lorenzo_coach",event_type:"lifecycle_updated",event_id:eventId,
        email:user.email,source:"scouting_regalo_canjeado",lifecycle:"client",
        payload:{product:SCOUTING_SLUG,enrollment_kind:"gift",entitlement_status:"claimed",livemode:true,
          stripe_session_id:sessionId,recipient_user_id:user.id}}),
      signal:AbortSignal.timeout(5000),
    });
    const ack=await response.json().catch(()=>null);
    if(!response.ok||ack?.gift_enrollment_status!=="recorded"||ack.event_id!==eventId)throw Error("hub_ack");
    await done(null);return true;
  }catch{
    await update({lease_token:null,lease_until:null,last_error:"gift_enrollment_pending",next_attempt_at:new Date(Date.now()+60000).toISOString()}).catch(()=>{});
    return false;
  }
}
