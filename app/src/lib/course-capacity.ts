import {limitedMethods} from "./course-payment-methods";
import type Stripe from "stripe";
import {createAdminClient} from "@/lib/supabase-admin";

type Snapshot={capacity:number;priority:number;amount:number;used:number;held:number;general:boolean};
export function allocation(s:Snapshot){
  if(![s.capacity,s.priority,s.used,s.held,s.amount].every(Number.isSafeInteger)||s.priority<=0||
     s.priority>=s.capacity||s.used<0||s.used>s.priority||s.held<0||s.held>s.used||s.amount<=0)
    throw Error("Aforo no válido");
  const released=s.general?s.priority-s.used:0;
  return {released,limit:s.capacity-s.priority+released,held:s.held,paid:s.used-s.held};
}

// Stripe counts completed payments cumulatively. Never subtract general sales from the limit.
export async function expandLink(stripe:Stripe,link:Stripe.PaymentLink,target:number){
  const current=link.restrictions?.completed_sessions;
  if(!current||current.limit>target||current.count>target)throw Error("Cupo de Stripe incoherente");
  if(current.limit===target)return;
  if(!link.active&&current.count!==current.limit)throw Error("Enlace pausado manualmente");
  const updated=await stripe.paymentLinks.update(link.id,{
    restrictions:{completed_sessions:{limit:target}},...(!link.active?{active:true}:{})
  },{idempotencyKey:"rollover-"+link.id+"-"+target});
  if(updated.restrictions?.completed_sessions.limit!==target)throw Error("Cupo sin confirmar");
}

// For future direct-sale courses, both phases use the same seat pool.
export async function seatCounts(stripe:Stripe,slug:string){
  const db=createAdminClient();
  const {data:expired}=await db.from("course_seats").select("session_id").eq("slug",slug)
    .is("paid_at",null).lte("expires_at",new Date().toISOString()).limit(30).throwOnError();
  for(const row of expired||[]){
    const session=await stripe.checkout.sessions.retrieve(row.session_id);
    if(session.status==="expired"&&session.payment_status==="unpaid"){
      await db.from("course_seats").delete().eq("session_id",row.session_id).is("paid_at",null).throwOnError();
    }
  }
  await db.from("course_seats").delete().eq("slug",slug).is("session_id",null)
    .lt("created_at",new Date(Date.now()-300000).toISOString()).throwOnError();
  const count=()=>db.from("course_seats").select("reservation",{count:"exact",head:true}).eq("slug",slug);
  const [all,early,held]=await Promise.all([count().throwOnError(),count().eq("priority",true).throwOnError(),
    count().eq("priority",true).is("paid_at",null).throwOnError()]);
  return {total:all.count!,early:early.count!,held:held.count!};
}

export async function limitedCheckout(stripe:Stripe,slug:string,priority:boolean,token:string|undefined,
  email:string|undefined,priceId:string,amount:number,tags:Record<string,string>){
  const db=createAdminClient();
  const methods=limitedMethods(await stripe.prices.retrieve(priceId));
  await seatCounts(stripe,slug);
  const {data}=await db.rpc("reserve_course_seat",{p_slug:slug,p_priority:priority,p_invitation:token||null})
    .maybeSingle().throwOnError();
  const seat=data as {reservation:string;session_id:string|null;created_at:string}|null;
  if(!seat)return null;
  if(seat.session_id){
    const session=await stripe.checkout.sessions.retrieve(seat.session_id);
    return session.status==="open"?session.url:null;
  }
  const key="seat-"+seat.reservation;
  if(priority&&!email)throw Error("Falta la invitación");
  const customer=priority?await stripe.customers.create({email},{idempotencyKey:key+"-customer"}):null;
  const site="https://www.jorgelorenzo.coach";
  const session=await stripe.checkout.sessions.create({
    mode:"payment",line_items:[{price:priceId,quantity:1}],payment_method_types:methods,
    ...(customer?{customer:customer.id,customer_update:{address:"auto",name:"auto"}}:{customer_creation:"always",customer_email:email}),
    metadata:{...tags,slug,course_seat:seat.reservation},expires_at:Math.floor(Date.parse(seat.created_at)/1000)+2400,
    automatic_tax:{enabled:true},tax_id_collection:{enabled:true},billing_address_collection:"required",
    invoice_creation:{enabled:true},success_url:site+"/gracias?session_id={CHECKOUT_SESSION_ID}",cancel_url:site+"/cursos/"+slug
  },{idempotencyKey:key});
  if(!session.url||session.status!=="open"||session.currency!=="eur"||session.amount_subtotal!==amount)throw Error("Precio no válido");
  await db.from("course_seats").update({session_id:session.id,expires_at:new Date(session.expires_at*1000).toISOString()})
    .eq("reservation",seat.reservation).is("paid_at",null).select("reservation").single().throwOnError();
  return session.url;
}
