import type Stripe from "stripe";
import {createAdminClient} from "@/lib/supabase-admin";

export const deadline=Date.parse("2027-01-01T00:00:00+01:00");
export function decemberStock(privateUsed:number,publicUsed:number,now=Date.now()){
  const used=privateUsed+publicUsed;
  if(![privateUsed,publicUsed].every(n=>Number.isSafeInteger(n)&&n>=0)||privateUsed<1||used>10)throw Error("Cupo de Scouting incorrecto");
  const discounted=now<deadline?10-used:0;
  return {discounted,regular:30-used-discounted};
}

export async function decemberCheckout(stripe:Stripe,price:string,slug:string,ref?:string){
  const db=createAdminClient();
  const {data}=await db.rpc("reserve_scouting_december").maybeSingle().throwOnError();
  const seat=data as {reservation:string}|null;
  if(!seat?.reservation||Date.now()>=deadline)return null;
  const site="https://www.jorgelorenzo.coach";
  const session=await stripe.checkout.sessions.create({
    mode:"payment",payment_method_types:["card","klarna"],customer_creation:"always",
    line_items:[{price,quantity:1}],metadata:{slug,scouting_december:seat.reservation},
    client_reference_id:ref,expires_at:Math.floor(Math.max(Date.now()+1860000,Math.min(deadline,Date.now()+2400000))/1000),
    billing_address_collection:"required",invoice_creation:{enabled:true},
    success_url:site+"/gracias?session_id={CHECKOUT_SESSION_ID}",cancel_url:site+"/cursos/"+slug
  },{idempotencyKey:"scout-dec-"+seat.reservation});
  if(!session.url||session.status!=="open"||session.amount_total!==9999||session.currency!=="eur")throw Error("Pago no disponible");
  await db.from("course_seats").update({session_id:session.id,expires_at:new Date(session.expires_at*1000).toISOString()})
    .eq("reservation",seat.reservation).eq("slug",slug).is("paid_at",null).select("reservation").single().throwOnError();
  return session.url;
}
export async function confirmDecember(session:Stripe.Checkout.Session,slug:string){
  if(session.payment_link||!session.metadata?.scouting_december||session.created*1000>=deadline)return false;
  const {data}=await createAdminClient().from("course_seats").update({paid_at:new Date().toISOString()})
    .eq("slug",slug).eq("reservation",session.metadata.scouting_december).eq("session_id",session.id)
    .select("reservation").maybeSingle().throwOnError();
  return !!data;
}
