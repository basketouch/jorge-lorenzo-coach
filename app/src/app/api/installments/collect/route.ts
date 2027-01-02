import {NextRequest, NextResponse} from "next/server";
import {createAdminClient} from "@/lib/supabase-admin";
import {installmentsProcessingEnabled,type Plan} from "@/lib/course-installments/model";
import {planStore} from "@/lib/course-installments/store";
import {sandboxStripe,collectDue} from "@/lib/course-installments/stripe";

export const dynamic="force-dynamic";
/** Existing scheduler may call this in an isolated test environment; never enables
 * a production schedule or charges real funds. */
export async function GET(req:NextRequest){
  if(!installmentsProcessingEnabled())return NextResponse.json({error:"No disponible"},{status:404});
  const secret=process.env.LAB_INSTALLMENTS_COLLECT_SECRET??process.env.CRON_SECRET;
  if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return NextResponse.json({error:"No autorizado"},{status:401});
  const {data,error}=await createAdminClient().from("course_installment_plans").select("*")
    .eq("stage","scheduled").is("review_reason",null).lte("due_at",new Date().toISOString()).order("due_at").limit(15);
  if(error)return NextResponse.json({error:"Reconciliación pendiente"},{status:503});
  const stripe=sandboxStripe(),db=planStore();
  const results=await Promise.allSettled((data??[]).map(p=>collectDue(stripe,db,p as Plan)));
  const {count:attention,error:attentionError}=await createAdminClient().from("course_installment_plans").select("id",{count:"exact",head:true}).in("stage",["billing_review","review","payment_failed"]);
  return NextResponse.json({processed:results.length,errors:results.filter(x=>x.status==="rejected").length,requiresReview:attentionError?null:attention},{status:results.some(x=>x.status==="rejected")?503:200});
}
