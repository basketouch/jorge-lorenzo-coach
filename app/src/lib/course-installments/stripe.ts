import Stripe from "stripe";
import { LAB_PLAN, MARKER, TERMS_VERSION, asId, dueFromFirstPaid, sandboxEnabled, type Plan } from "./model";
import type { Store } from "./store";

const stamp = (s:number) => new Date(s*1000).toISOString();
const metadata = (id:string) => ({ kind:MARKER, plan_id:id, terms:TERMS_VERSION });
const verify = (ok:unknown, message:string) => { if(!ok) throw new Error(message); };
export function sandboxStripe() {
  if (!sandboxEnabled()) throw new Error("Piloto no habilitado");
  return new Stripe(process.env.LAB_INSTALLMENTS_STRIPE_KEY!);
}
export function pilotPrices() {
  return {first:process.env.LAB_INSTALLMENTS_FIRST_PRICE!, second:process.env.LAB_INSTALLMENTS_SECOND_PRICE!, configuration:process.env.LAB_INSTALLMENTS_TEST_PMC!};
}
export async function assertPrice(stripe:Stripe,id:string,amount:number) {
  const p=await stripe.prices.retrieve(id);
  verify(!p.livemode&&p.active&&p.type==="one_time"&&p.currency==="eur"&&p.unit_amount===amount&&p.tax_behavior==="inclusive","Precio de prueba incorrecto");
  return p;
}
export async function startCheckout(stripe:Stripe, db:Store, plan:Plan, email:string, origin:string, prices:{first:string;second:string;configuration:string}) {
  verify(plan.stage==="reserved"&&!plan.review_reason,"Ya existe un plan de pago");
  // No new Checkout after the provider's idempotency window or an expired checkout.
  if(plan.checkout_id) {
    const cs=await stripe.checkout.sessions.retrieve(plan.checkout_id);
    verify(!cs.livemode&&cs.status==="open"&&cs.metadata?.plan_id===plan.id&&cs.url,"Sesión no disponible; revisar el plan");
    return cs.url!;
  }
  verify(Date.now()-Date.parse(plan.created_at)<22*3600000,"Reserva caducada; revisión necesaria");
  const p1=await assertPrice(stripe,prices.first,LAB_PLAN.first);
  const p2=await assertPrice(stripe,prices.second,LAB_PLAN.second);
  verify(asId(p1.product)===asId(p2.product),"Los dos precios deben representar el mismo producto");
  const config=await stripe.paymentMethodConfigurations.retrieve(prices.configuration);
  verify(config.active&&!config.livemode&&config.card?.available&&
    Object.entries(config).every(([name,v])=>{
      if(!v||typeof v!=="object"||!("available" in v))return true;
      return name==="card"||name==="apple_pay"||name==="google_pay"||!v.available;
    }),"El piloto necesita una configuración separada de tarjeta");
  const cs=await stripe.checkout.sessions.create({
    mode:"payment",payment_method_configuration:prices.configuration,line_items:[{price:prices.first,quantity:1}],
    integration_identifier:"jlc-lab-installments-ahtkndrq",
    customer_creation:"always",customer_email:email,client_reference_id:plan.id,
    metadata:metadata(plan.id),payment_intent_data:{setup_future_usage:"off_session",metadata:metadata(plan.id)},
    billing_address_collection:"required",adaptive_pricing:{enabled:false},
    automatic_tax:{enabled:true},tax_id_collection:{enabled:true},
    custom_text:{submit:{message:"PRUEBA. 125 € ahora y un único segundo cobro de 124,99 € 30 días después. Total 249,99 €, sin intereses ni renovación. Autorizas guardar el método de pago para ese segundo cobro."}},
    success_url:origin+"/cursos/laboratorio-2526/pago-en-dos?result=paid",
    cancel_url:origin+"/cursos/laboratorio-2526/pago-en-dos?result=cancelled",
  },{idempotencyKey:"lab-first-"+plan.id});
  verify(!cs.livemode&&cs.url,"Checkout de prueba no válido");
  const won=await db.patch(plan.id,{checkout_id:cs.id},{checkout_id:null,stage:"reserved"});
  const current=won??await db.get(plan.id);
  verify(current?.checkout_id===cs.id,"Conflicto de Checkout");
  return cs.url!;
}
async function verifiedCharge(stripe:Stripe,piId:string,amount:number,customerId:string) {
  const pi=await stripe.paymentIntents.retrieve(piId);
  verify(!pi.livemode&&pi.status==="succeeded"&&pi.amount===amount&&pi.amount_received===amount&&pi.currency==="eur"&&asId(pi.customer)===customerId,"Cobro no verificado");
  const chargeId=asId(pi.latest_charge);
  verify(chargeId,"Cargo ausente");
  const ch=await stripe.charges.retrieve(chargeId!);
  verify(!ch.livemode&&ch.paid&&ch.captured&&ch.amount===amount&&ch.amount_refunded===0&&!ch.disputed,"Cargo revertido o en disputa");
  return {pi,ch};
}
async function markReview(db:Store,id:string,reason:string) {
  await db.patch(id,{stage:"review",review_reason:reason});
}
export async function registerFirst(stripe:Stripe,db:Store,sessionId:string,prices:{first:string;second:string}) {
  const session=await stripe.checkout.sessions.retrieve(sessionId);
  verify(!session.livemode&&session.metadata?.kind===MARKER&&session.metadata.terms===TERMS_VERSION,"Checkout ajeno al piloto");
  if(session.status!=="complete"||session.payment_status!=="paid")return;
  verify(session.mode==="payment"&&session.amount_total===LAB_PLAN.first&&session.currency==="eur","Importe inicial no válido");
  const plan=await db.get(session.client_reference_id??"");
  verify(plan&&session.metadata?.plan_id===plan.id&&plan.checkout_id===session.id,"Reserva no válida");
  if(!plan||plan.review_reason||plan.stage==="settled")return;
  const items=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
  verify(!items.has_more&&items.data.length===1&&items.data[0].quantity===1&&items.data[0].price?.id===prices.first,"Precio inicial incorrecto");
  const customerId=asId(session.customer),piId=asId(session.payment_intent);
  verify(customerId&&piId,"Cliente o pago no válido");
  const {pi,ch}=await verifiedCharge(stripe,piId!,LAB_PLAN.first,customerId!);
  const method=asId(pi.payment_method);
  verify(method&&pi.setup_future_usage==="off_session","Método no autorizado para el segundo cobro");
  const pm=await stripe.paymentMethods.retrieve(method!);
  verify(!pm.livemode&&pm.type==="card"&&asId(pm.customer)===customerId,"Método no guardado en el cliente");
  const firstPaidAt=stamp(ch.created), dueAt=stamp(dueFromFirstPaid(ch.created));
  if(!plan.first_intent_id) await db.patch(plan.id,{
    stage:"first_paid",first_intent_id:piId,customer_id:customerId,method_id:method,first_paid_at:firstPaidAt,due_at:dueAt
  },{stage:"reserved",first_intent_id:null,review_reason:null});
  const canonical=await db.get(plan.id);
  verify(canonical?.first_intent_id===piId&&canonical.customer_id===customerId,"Pago inicial en conflicto");
  if(canonical&&!canonical.review_reason)await ensureSecondInvoice(stripe,db,canonical,prices.second);
}

export async function ensureSecondInvoice(stripe:Stripe,db:Store,plan:Plan,priceId:string) {
  if(plan.review_reason||plan.stage==="settled"||plan.stage==="billing_review"||!plan.first_intent_id||!plan.customer_id||!plan.method_id||!plan.due_at)return;
  // A new standalone invoice is always non-advancing until its exact contents and stored id are verified.
  await verifiedCharge(stripe,plan.first_intent_id,LAB_PLAN.first,plan.customer_id);
  await assertPrice(stripe,priceId,LAB_PLAN.second);
  let invoiceId=plan.invoice_id;
  if(!invoiceId) {
    verify(Date.now()-Date.parse(plan.first_paid_at!)<22*3600000,"Revisar antes de crear factura tras caducar la idempotencia");
    const inv=await stripe.invoices.create({
      customer:plan.customer_id,collection_method:"charge_automatically",currency:"eur",
      auto_advance:false,default_payment_method:plan.method_id,pending_invoice_items_behavior:"exclude",
      automatic_tax:{enabled:true},discounts:[],metadata:metadata(plan.id),
      description:"PRUEBA · Segundo y último cobro del Laboratorio 25/26 (no suscripción)"
    },{idempotencyKey:"lab-second-draft-"+plan.id});
    verify(!inv.livemode&&inv.status==="draft"&&inv.auto_advance===false,"Borrador incorrecto");
    const stored=await db.patch(plan.id,{invoice_id:inv.id},{invoice_id:null,review_reason:null});
    const actual=stored??await db.get(plan.id);
    verify(actual?.invoice_id===inv.id&&!actual.review_reason,"Borrador no registrado");
    invoiceId=inv.id;
  }
  const inv=await stripe.invoices.retrieve(invoiceId);
  verify(!inv.livemode&&asId(inv.customer)===plan.customer_id&&inv.metadata?.kind===MARKER&&inv.metadata.plan_id===plan.id,"Factura ajena");
  if(inv.status!=="draft")return;
  const lines=await stripe.invoices.listLineItems(invoiceId,{limit:2});
  if(!lines.data.length) {
    verify(Date.now()-Date.parse(plan.first_paid_at!)<22*3600000,"Revisar factura pendiente");
    await stripe.invoiceItems.create({customer:plan.customer_id,invoice:invoiceId,
      pricing:{price:priceId},quantity:1,discountable:false,metadata:metadata(plan.id)},
      {idempotencyKey:"lab-second-line-"+plan.id});
  }
  const [fresh,items,current]=await Promise.all([stripe.invoices.retrieve(invoiceId),stripe.invoices.listLineItems(invoiceId,{limit:2}),db.get(plan.id)]);
  verify(current?.invoice_id===invoiceId&&!current.review_reason,"Plan bloqueado");
  verify(!items.has_more&&items.data.length===1&&items.data[0].amount===LAB_PLAN.second&&
    fresh.currency==="eur"&&fresh.total===LAB_PLAN.second&&fresh.amount_due===LAB_PLAN.second&&fresh.collection_method==="charge_automatically"&&
    asId(fresh.default_payment_method)===plan.method_id,"Importe diferido incorrecto");
  const due=Math.floor(Date.parse(plan.due_at)/1000);
  if(!fresh.auto_advance) {
    verify(due>Date.now()/1000,"La fecha de cobro ha pasado; revisar");
    await verifiedCharge(stripe,plan.first_intent_id,LAB_PLAN.first,plan.customer_id);
    const scheduled=await stripe.invoices.update(invoiceId,{auto_advance:true,automatically_finalizes_at:due},{idempotencyKey:"lab-second-schedule-"+plan.id});
    verify(scheduled.auto_advance&&scheduled.automatically_finalizes_at===due,"Stripe no confirmó fecha");
  } else verify(fresh.automatically_finalizes_at===due,"Fecha de cobro no coincide");
  await db.patch(plan.id,{stage:"scheduled"},{stage:"first_paid",review_reason:null});
  const after=await db.get(plan.id);
  if(after?.review_reason)await disableSecondInvoice(stripe,invoiceId);
}

export async function reconcileInvoice(stripe:Stripe,db:Store,invoiceId:string) {
  const p=await db.by("invoice_id",invoiceId);
  if(!p||p.review_reason)return;
  const inv=await stripe.invoices.retrieve(invoiceId);
  verify(!inv.livemode&&inv.metadata?.kind===MARKER&&inv.metadata.plan_id===p.id&&asId(inv.customer)===p.customer_id,"Factura ajena");
  if(inv.status==="void"||inv.status==="uncollectible") {await markReview(db,p.id,"second_void_or_uncollectible");return;}
  if(inv.status==="draft"){
    if(inv.last_finalization_error||inv.automatic_tax?.status==="requires_location_inputs"||inv.automatic_tax?.status==="failed"){
      // Distinguish an invoice the merchant could not issue from a declined card.
      // The signed event triggers a canonical read; stale failures cannot undo a paid invoice.
      await db.patch(p.id,{stage:"billing_review",billing_issue:"invoice_finalization_failed"},{stage:p.stage,review_reason:null});
    }
    return;
  }
  if(inv.status!=="paid"){
    if(inv.status==="open"&&p.stage!=="settled"){
      const finalizedAt=inv.status_transitions?.finalized_at;
      const patch:Partial<Plan>={stage:inv.attempted?"payment_failed":"scheduled",billing_issue:null};
      if(finalizedAt)patch.invoice_finalized_at=stamp(finalizedAt);
      // A late failure event cannot overwrite a concurrent settled/risk update.
      await db.patch(p.id,patch,{stage:p.stage,review_reason:null,second_intent_id:null});
    }
    return;
  }
  verify(inv.total===LAB_PLAN.second&&inv.amount_paid===LAB_PLAN.second&&inv.amount_remaining===0&&inv.currency==="eur","Segundo importe incorrecto");
  const payments=await stripe.invoicePayments.list({invoice:invoiceId,limit:10});
  const paid=payments.data.filter(v=>v.status==="paid");
  verify(!payments.has_more&&paid.length===1&&paid[0].amount_paid===LAB_PLAN.second&&paid[0].payment.type==="payment_intent","Segundo cobro no acreditado");
  const pi=asId(paid[0].payment.payment_intent);
  verify(pi&&pi!==p.first_intent_id&&p.customer_id,"Cobro repetido o sin cliente");
  await verifiedCharge(stripe,pi!,LAB_PLAN.second,p.customer_id!);
  await verifiedCharge(stripe,p.first_intent_id!,LAB_PLAN.first,p.customer_id!);
  const secondPaidAt=paid[0].status_transitions.paid_at;
  verify(secondPaidAt,"Fecha de cobro ausente");
  await db.patch(p.id,{stage:"settled",billing_issue:null,second_intent_id:pi,second_paid_at:stamp(secondPaidAt!)},{review_reason:null,second_intent_id:null});
}
export async function blockRisk(stripe:Stripe,db:Store,piId:string,reason:string) {
  let p=await db.by("first_intent_id",piId)??await db.by("second_intent_id",piId);
  // A risk notification can arrive before the first-payment webhook. Resolve the signed
  // PaymentIntent to its Checkout Session and reservation rather than using client input.
  if(!p){
    const sessions=await stripe.checkout.sessions.list({payment_intent:piId,limit:2});
    const cs=sessions.data.find(s=>!s.livemode&&s.metadata?.kind===MARKER);
    if(cs&&cs.client_reference_id)p=await db.get(cs.client_reference_id);
    if(p&&p.checkout_id!==cs?.id)p=null;
  }
  if(!p){
    const matches=await stripe.invoicePayments.list({payment:{type:"payment_intent",payment_intent:piId},limit:10});
    for(const payment of matches.data){
      const invoiceId=asId(payment.invoice);
      if(invoiceId)p=await db.by("invoice_id",invoiceId);
      if(p)break;
    }
  }
  if(!p)return;
  await markReview(db,p.id,reason);
  const latest=await db.get(p.id);
  if(latest?.invoice_id)await disableSecondInvoice(stripe,latest.invoice_id);
}
async function disableSecondInvoice(stripe:Stripe,id:string) {
  const i=await stripe.invoices.retrieve(id);
  verify(!i.livemode&&i.metadata?.kind===MARKER,"No se puede modificar una factura externa");
  if(i.status==="draft")await stripe.invoices.update(i.id,{auto_advance:false});
  if(i.status==="open")await stripe.invoices.voidInvoice(i.id);
}

/** Recovery uses the existing invoice; it never creates another Checkout or charge. */
export async function recoveryLink(stripe:Stripe,plan:Plan) {
  if(plan.review_reason||plan.stage==="settled"||!plan.invoice_id)return null;
  const inv=await stripe.invoices.retrieve(plan.invoice_id);
  if(inv.livemode||inv.status!=="open"||asId(inv.customer)!==plan.customer_id||
      inv.metadata?.plan_id!==plan.id||inv.metadata.kind!==MARKER||inv.currency!=="eur"||
      inv.amount_due!==LAB_PLAN.second||!inv.hosted_invoice_url)return null;
  const url=new URL(inv.hosted_invoice_url);
  return url.protocol==="https:"&&url.hostname==="invoice.stripe.com"?url.href:null;
}
