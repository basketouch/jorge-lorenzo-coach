import {NextRequest,NextResponse} from "next/server";
import {isInternalTest} from "@/lib/admin-test";
import {openingAccess} from "@/lib/course-opening";
import {createAdminClient} from "@/lib/supabase-admin";
import {SCOUTING_ID,SCOUTING_SLUG,scoutingOffer} from "@/lib/scouting-payment-links";
import {scoutingAttribution} from "@/lib/scouting-source";
import {GIFT_CONTENT,newGiftIntent,newGiftSalesEnabled,giftRequestAllowed} from "@/lib/course-gifts";

export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
  if(!giftRequestAllowed(req.headers.get("origin"),req.nextUrl.origin))return new Response(null,{status:403});
  const page=new URL("/cursos/"+SCOUTING_SLUG,req.url);
  const tags=scoutingAttribution(req.nextUrl.searchParams.get("ref"));
  if(tags.utm_source&&tags.utm_campaign){
    page.searchParams.set("utm_source",tags.utm_source);page.searchParams.set("utm_campaign",tags.utm_campaign);
  }
  page.searchParams.set("utm_content",GIFT_CONTENT);
  const back=()=>NextResponse.redirect(page,303);
  if(!newGiftSalesEnabled()||req.nextUrl.searchParams.get("price")!=="12000")return back();
  try{
    if(await isInternalTest())return back(); // No real Stripe links for owner preview.
    const db=createAdminClient();
    const {data:course,error}=await db.from("cursos").select("activo,en_venta,fecha_apertura,fecha_cierre")
      .eq("id",SCOUTING_ID).eq("slug",SCOUTING_SLUG).maybeSingle();
    if(error||!course?.activo)return back();
    if(!(course.en_venta||(course.fecha_apertura&&new Date(course.fecha_apertura)<=new Date()))||
       (course.fecha_cierre&&new Date(course.fecha_cierre)<=new Date()))return back();
    const access=await openingAccess(SCOUTING_SLUG);
    if(!access.allowed||access.priority)return back();
    const offer=await scoutingOffer(false);
    if(offer.estado!=="disponible"||offer.precio!==12000||!offer.url.startsWith("https://buy.stripe.com/"))return back();
    // Reuse the identical Stripe payment link and its existing seat cap; no independent session.
    const intent=newGiftIntent();
    if((await db.from("gift_checkout_intents").insert({token_hash:intent.digest,attribution:{...tags,utm_content:GIFT_CONTENT}})).error)return back();
    const checkout=new URL(offer.url);
    checkout.searchParams.set("client_reference_id",intent.ref);
    const response=NextResponse.redirect(checkout,303);
    response.headers.set("Cache-Control","no-store");
    return response;
  }catch{return back();}
}
