import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import {dispatchGiftEnrollment,giftHubReady} from "@/lib/gift-recipient-outbox";
import { dispatchCoursePurchase } from "@/lib/course-purchase-outbox";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret) return NextResponse.json({error:"Unauthorized"},{status:401});
  const admin = createAdminClient();
  const { data, error } = await admin.from("course_purchase_events").select("session_id")
    .is("completed_at", null).lte("next_attempt_at", new Date().toISOString())
    .or("last_error.is.null,and(last_error.neq.legacy_access_manual_review,last_error.neq.scouting_welcome_disabled_manual_review)")
    .order("next_attempt_at").limit(15);
  if (error) return NextResponse.json({error:"Reconciliation error"},{status:503});
  const results = await Promise.all((data ?? []).map(row=>dispatchCoursePurchase(admin,row.session_id)));
  const normal={processed:results.length,settled:results.filter(Boolean).length};
  if(!giftHubReady())return NextResponse.json(normal);
  const {data:gifts,error:giftError}=await admin.from("gift_recipient_events").select("gift_id")
    .is("completed_at",null).lte("next_attempt_at",new Date().toISOString()).order("next_attempt_at").limit(15);
  if(giftError)return NextResponse.json({...normal,giftReconciliation:"pending"},{status:503});
  const giftResults=await Promise.all((gifts??[]).map(row=>dispatchGiftEnrollment(admin,row.gift_id)));
  return NextResponse.json({...normal,giftProcessed:giftResults.length,giftSettled:giftResults.filter(Boolean).length});
}
