import type Stripe from "stripe";
import {createAdminClient} from "@/lib/supabase-admin";

const seats="scouting_priority_seats";
const site="https://www.jorgelorenzo.coach";
const normalize=(value?:string|null)=>value?.trim().toLowerCase();

// A delayed webhook must never free a paid seat. Only Stripe can confirm expiry.
export async function inventory(stripe:Stripe){
  const db=createAdminClient();
  const {data:pending}=await db.from(seats).select("session_id").is("paid_at",null)
    .lte("expires_at",new Date().toISOString()).throwOnError();
  await Promise.all((pending||[]).map(async row=>{
    const session=await stripe.checkout.sessions.retrieve(row.session_id);
    if(session.status==="expired"&&session.payment_status==="unpaid"){
      await db.from(seats).delete().eq("session_id",row.session_id).is("paid_at",null).throwOnError();
    }
  }));
  await db.from(seats).delete().is("session_id",null).lt("created_at",new Date(Date.now()-300000).toISOString()).throwOnError();
  const {data}=await db.from(seats).select("invitation,paid_at").throwOnError();
  return data||[];
}

export async function privateCheckout(stripe:Stripe,invitation:string,price:string,slug:string,ref?:string){
  const db=createAdminClient();
  const {data:row}=await db.rpc("reserve_scouting_priority",{p_invitation:invitation}).maybeSingle().throwOnError();
  const seat=row as {reservation:string;session_id:string|null;email:string;invitation:string;created_at:string}|null;
  if(!seat||seat.invitation!==invitation)return null;
  if(seat.session_id){
    const session=await stripe.checkout.sessions.retrieve(seat.session_id);
    return session.status==="open"?session.url:null;
  }
  const key="scouting-"+seat.reservation;
  const customer=await stripe.customers.create({email:seat.email},{idempotencyKey:key+"-customer"});
  if(normalize(customer.email)!==seat.email)throw Error("Destinatario incorrecto");
  const session=await stripe.checkout.sessions.create({
    mode:"payment",customer:customer.id,payment_method_types:["card","klarna"],
    line_items:[{price,quantity:1}],metadata:{slug,scouting_reservation:seat.reservation},
    client_reference_id:ref,expires_at:Math.floor(Date.parse(seat.created_at)/1000)+2400,
    billing_address_collection:"required",invoice_creation:{enabled:true},
    success_url:site+"/gracias?session_id={CHECKOUT_SESSION_ID}",cancel_url:site+"/cursos/"+slug
  },{idempotencyKey:key+"-session"});
  if(!session.url||session.status!=="open"||session.amount_total!==9999||session.currency!=="eur"||session.customer!==customer.id)
    throw Error("Sesión incorrecta");
  // Never expose a checkout URL before binding the exact session to the seat.
  await db.from(seats).update({customer_id:customer.id,session_id:session.id,expires_at:new Date(session.expires_at*1000).toISOString()})
    .eq("reservation",seat.reservation).eq("invitation",invitation).is("paid_at",null).select("seat").single().throwOnError();
  return session.url;
}

export async function confirmPrivateSeat(session:Stripe.Checkout.Session){
  const reservation=session.metadata?.scouting_reservation;
  const email=normalize(session.customer_details?.email);
  const customer=typeof session.customer==="string"?session.customer:session.customer?.id;
  if(!reservation||!customer||!email||session.payment_link||session.status!=="complete"||session.payment_status!=="paid"||
      session.amount_total!==9999||session.currency!=="eur")return false;
  const db=createAdminClient();
  const {data}=await db.from(seats).select("seat,paid_at").eq("reservation",reservation).eq("session_id",session.id)
    .eq("customer_id",customer).eq("email",email).maybeSingle().throwOnError();
  if(!data)return false;
  if(!data.paid_at)await db.from(seats).update({paid_at:new Date().toISOString()}).eq("reservation",reservation)
    .eq("session_id",session.id).select("seat").single().throwOnError();
  return true;
}
