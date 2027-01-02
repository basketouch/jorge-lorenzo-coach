import Stripe from "stripe";
import { LAB_PLAN, TERMS_VERSION, asId, dueFromFirstPaid, installmentsProcessingEnabled, expectedLivemode, installmentMarker, type Plan } from "./model";
import type { Store } from "./store";

const stamp = (s:number) => new Date(s*1000).toISOString();
const metadata = (id:string) => ({ kind:installmentMarker(), plan_id:id, terms:TERMS_VERSION });
const verify = (ok:unknown, message:string) => { if(!ok) throw new Error(message); };
export function sandboxStripe() {
  if (!installmentsProcessingEnabled()) throw new Error("Piloto no habilitado");
  return new Stripe(expectedLivemode()?process.env.LAB_INSTALLMENTS_LIVE_STRIPE_KEY!:process.env.LAB_INSTALLMENTS_STRIPE_KEY!);
}
export function pilotPrices() {
  return expectedLivemode()?{first:process.env.LAB_INSTALLMENTS_LIVE_FIRST_PRICE!,second:process.env.LAB_INSTALLMENTS_LIVE_TOTAL_PRICE!,configuration:process.env.LAB_INSTALLMENTS_LIVE_PMC!}:{first:process.env.LAB_INSTALLMENTS_FIRST_PRICE!, second:process.env.LAB_INSTALLMENTS_TOTAL_PRICE!, configuration:process.env.LAB_INSTALLMENTS_TEST_PMC!};
}
export async function assertPrice(stripe:Stripe,id:string,amount:number) {
  const p=await stripe.prices.retrieve(id);
  verify(p.livemode===expectedLivemode()&&p.active&&p.type==="one_time"&&p.currency==="eur"&&p.unit_amount===amount&&p.tax_behavior==="inclusive","Precio incorrecto");
  return p;
}
export async function startCheckout(stripe:Stripe, db:Store, plan:Plan, email:string, origin:string, prices:{first:string;second:string;configuration:string}) {
  verify(plan.stage==="reserved"&&!plan.review_reason,"Ya existe un plan de pago");
  if(plan.checkout_id) {
    const cs=await stripe.checkout.sessions.retrieve(plan.checkout_id);
    verify(cs.livemode===expectedLivemode()&&cs.metadata?.kind===installmentMarker()&&cs.metadata.plan_id===plan.id,"Sesión ajena");
    if(cs.status==="open"&&cs.url)return cs.url;
    // A verified, expired, unpaid session cannot be charged. Advance the durable
    // generation before opening a fresh session; never reuse an uncertain ID.
    verify(cs.status==="expired"&&cs.payment_status==="unpaid"&&!cs.payment_intent&&!plan.first_intent_id,"Sesión no disponible; revisar el plan");
    const generation=plan.checkout_generation??0;
    const updated=await db.patch(plan.id,{checkout_id:null,checkout_generation:generation+1,checkout_attempt_at:new Date().toISOString()},{checkout_id:cs.id,stage:"reserved",review_reason:null,checkout_generation:generation});
    verify(updated,"La reserva está siendo actualizada");
    plan=updated!;
  }
  verify(Date.now()-Date.parse(plan.checkout_attempt_at??plan.created_at)<22*3600000,"Reserva caducada; revisión necesaria");
  const p1=await assertPrice(stripe,prices.first,LAB_PLAN.first);
  const p2=await assertPrice(stripe,prices.second,LAB_PLAN.total);
  verify(asId(p1.product)===asId(p2.product),"Los dos precios deben representar el mismo producto");
  const config=await stripe.paymentMethodConfigurations.retrieve(prices.configuration);
  verify(config.active&&config.livemode===expectedLivemode()&&config.card?.available&&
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
    automatic_tax:{enabled:false},invoice_creation:{enabled:false},tax_id_collection:{enabled:true},
    custom_text:{submit:{message:(expectedLivemode()?"":"PRUEBA. ")+"125 € ahora y un único segundo cobro de 124,99 € 30 días después. Total 249,99 €, sin intereses ni renovación. Autorizas guardar el método de pago para ese segundo cobro."}},
    success_url:origin+"/cursos/laboratorio-2526/pago-en-dos?result=paid",
    cancel_url:origin+"/cursos/laboratorio-2526/pago-en-dos?result=cancelled",
  },{idempotencyKey:"lab-first-"+plan.id+"-"+(plan.checkout_generation??0)});
  verify(cs.livemode===expectedLivemode()&&cs.url,"Checkout no válido");
  const won=await db.patch(plan.id,{checkout_id:cs.id},{checkout_id:null,stage:"reserved"});
  const current=won??await db.get(plan.id);
  verify(current?.checkout_id===cs.id,"Conflicto de Checkout");
  return cs.url!;
}
async function verifiedCharge(stripe:Stripe,piId:string,amount:number,customerId:string) {
  const pi=await stripe.paymentIntents.retrieve(piId);
  verify(pi.livemode===expectedLivemode()&&pi.status==="succeeded"&&pi.amount===amount&&pi.amount_received===amount&&pi.currency==="eur"&&asId(pi.customer)===customerId,"Cobro no verificado");
  const chargeId=asId(pi.latest_charge);
  verify(chargeId,"Cargo ausente");
  const ch=await stripe.charges.retrieve(chargeId!);
  verify(ch.livemode===expectedLivemode()&&ch.paid&&ch.captured&&ch.amount===amount&&ch.amount_refunded===0&&!ch.disputed,"Cargo revertido o en disputa");
  return {pi,ch};
}
async function markReview(db:Store,id:string,reason:string) {
  await db.patch(id,{stage:"review",review_reason:reason});
}
export async function registerFirst(stripe:Stripe,db:Store,sessionId:string,prices:{first:string;second:string}) {
  const session=await stripe.checkout.sessions.retrieve(sessionId);
  verify(session.livemode===expectedLivemode()&&session.metadata?.kind===installmentMarker()&&session.metadata.terms===TERMS_VERSION,"Checkout ajeno al piloto");
  if(session.status!=="complete"||session.payment_status!=="paid")return;
  verify(session.mode==="payment"&&session.amount_total===LAB_PLAN.first&&session.currency==="eur"&&session.automatic_tax?.enabled===false&&!session.invoice,"Importe inicial no válido o factura duplicada");
  const plan=await db.get(session.client_reference_id??"");
  verify(plan&&session.metadata?.plan_id===plan.id&&plan.checkout_id===session.id,"Reserva no válida");
  if(!plan||plan.stage==="settled"||(plan.review_reason&&plan.review_reason!=="ordinary_purchase_exists"))return;
  const items=await stripe.checkout.sessions.listLineItems(session.id,{limit:2});
  verify(!items.has_more&&items.data.length===1&&items.data[0].quantity===1&&items.data[0].price?.id===prices.first,"Precio inicial incorrecto");
  const customerId=asId(session.customer),piId=asId(session.payment_intent);
  verify(customerId&&piId,"Cliente o pago no válido");
  const {pi,ch}=await verifiedCharge(stripe,piId!,LAB_PLAN.first,customerId!);
  const method=asId(pi.payment_method);
  verify(method&&pi.setup_future_usage==="off_session","Método no autorizado para el segundo cobro");
  const pm=await stripe.paymentMethods.retrieve(method!);
  verify(pm.livemode===expectedLivemode()&&pm.type==="card"&&asId(pm.customer)===customerId,"Método no guardado en el cliente");
  const firstPaidAt=stamp(ch.created), dueAt=stamp(dueFromFirstPaid(ch.created));
  const collision=plan.review_reason==="ordinary_purchase_exists"||!!(await db.hasOrdinaryPurchase?.(plan.user_id));
  if(!plan.first_intent_id) {
    const initial={first_intent_id:piId,customer_id:customerId,method_id:method,first_paid_at:firstPaidAt,due_at:dueAt};
    if(collision)await db.patch(plan.id,{...initial,stage:"review",review_reason:"ordinary_purchase_exists"},{stage:plan.stage,first_intent_id:null,review_reason:plan.review_reason});
    else await db.patch(plan.id,{...initial,stage:"first_paid"},{stage:"reserved",first_intent_id:null,review_reason:null});
    // A conventional purchase may have appeared while the first webhook verified the charge.
    const check=await db.get(plan.id);
    if(check?.review_reason==="ordinary_purchase_exists"&&!check.first_intent_id)
      await db.patch(plan.id,initial,{stage:"review",first_intent_id:null,review_reason:"ordinary_purchase_exists"});
  }
  const canonical=await db.get(plan.id);
  verify(canonical?.first_intent_id===piId&&canonical.customer_id===customerId,"Pago inicial en conflicto");
  if(canonical&&!canonical.review_reason)await ensureSecondInvoice(stripe,db,canonical,prices.second);
}

/** One invoice for the complete course; attach the first captured payment. Never
 * let the invoice advance or charge automatically before the due-date worker. */
export async function ensureSecondInvoice(stripe:Stripe,db:Store,plan:Plan,priceId:string) {
  if(plan.review_reason||plan.stage==="settled"||plan.stage==="billing_review"||!plan.first_intent_id||!plan.customer_id||!plan.method_id||!plan.due_at)return;
  await verifiedCharge(stripe,plan.first_intent_id,LAB_PLAN.first,plan.customer_id);
  await assertPrice(stripe,priceId,LAB_PLAN.total);
  const due=Math.floor(Date.parse(plan.due_at)/1000);
  let invoiceId=plan.invoice_id;
  if(!invoiceId) {
    verify(Date.now()-Date.parse(plan.first_paid_at!)<22*3600000&&due>Date.now()/1000,"Revisar antes de crear factura tras caducar la idempotencia");
    const inv=await stripe.invoices.create({
      customer:plan.customer_id,collection_method:"send_invoice",currency:"eur",
      auto_advance:false,due_date:due,default_payment_method:plan.method_id,pending_invoice_items_behavior:"exclude",
      automatic_tax:{enabled:true},discounts:[],metadata:metadata(plan.id),
      description:(expectedLivemode()?"":"PRUEBA · ")+"Laboratorio 25/26 · Única factura, dos cobros sin suscripción"
    },{idempotencyKey:"lab-order-invoice-"+plan.id});
    verify(inv.livemode===expectedLivemode()&&inv.status==="draft"&&inv.auto_advance===false,"Borrador incorrecto");
    const stored=await db.patch(plan.id,{invoice_id:inv.id},{invoice_id:null,review_reason:null});
    const actual=stored??await db.get(plan.id);
    verify(actual?.invoice_id===inv.id&&!actual.review_reason,"Borrador no registrado");
    invoiceId=inv.id;
  }
  let inv=await stripe.invoices.retrieve(invoiceId);
  verifyInvoiceOwnership(inv,plan);
  if(inv.status==="draft") {
    const lines=await stripe.invoices.listLineItems(invoiceId,{limit:2});
    if(!lines.data.length) {
      verify(Date.now()-Date.parse(plan.first_paid_at!)<22*3600000,"Revisar factura pendiente");
      await stripe.invoiceItems.create({customer:plan.customer_id,invoice:invoiceId,
        pricing:{price:priceId},quantity:1,discountable:false,metadata:metadata(plan.id)},
        {idempotencyKey:"lab-order-line-"+plan.id});
    }
    const [fresh,items,current]=await Promise.all([stripe.invoices.retrieve(invoiceId),stripe.invoices.listLineItems(invoiceId,{limit:2}),db.get(plan.id)]);
    verify(current?.invoice_id===invoiceId&&!current.review_reason,"Plan bloqueado");
    verify(!items.has_more&&items.data.length===1&&items.data[0].amount===LAB_PLAN.total&&
      fresh.total===LAB_PLAN.total&&fresh.amount_due===LAB_PLAN.total&&fresh.automatic_tax?.status==="complete"&&
      fresh.due_date===due&&fresh.collection_method==="send_invoice"&&!fresh.auto_advance&&
      asId(fresh.default_payment_method)===plan.method_id,"Importe o IVA de factura incorrecto");
    inv=await stripe.invoices.finalizeInvoice(invoiceId,{auto_advance:false},{idempotencyKey:"lab-order-finalize-"+plan.id});
  }
  verifyInvoiceOwnership(inv,plan);
  if(inv.status==="paid"){await reconcileInvoice(stripe,db,invoiceId);return;}
  verify(inv.status==="open"&&!inv.auto_advance&&inv.total===LAB_PLAN.total,"Factura no disponible");
  // Only attach a captured first payment if no other payment has been recorded.
  if(inv.amount_paid===0){
    const current=await db.get(plan.id);
    verify(!current?.review_reason&&current?.first_intent_id===plan.first_intent_id,"Plan bloqueado");
    inv=await stripe.invoices.attachPayment(invoiceId,{payment_intent:plan.first_intent_id},{idempotencyKey:"lab-first-attach-"+plan.id});
  }
  if(inv.status==="paid"){await reconcileInvoice(stripe,db,invoiceId);return;}
  verify(inv.amount_paid===LAB_PLAN.first&&inv.amount_remaining===LAB_PLAN.second&&inv.amount_overpaid===0,"No coincide el saldo de la factura");
  const paid=await paidInvoiceIntents(stripe,invoiceId);
  verify(paid.length===1&&paid[0].id===plan.first_intent_id&&paid[0].amount===LAB_PLAN.first,"No coincide primer cobro");
  await db.patch(plan.id,{...fiscalSnapshot(inv),stage:"scheduled",billing_issue:null},{stage:plan.stage,review_reason:null,second_attempt_at:null});
}

/** Snapshot of the issued Stripe document, not a VAT declaration. Tax is
 * provider-reported; do not infer it from cash movements or a hard-coded rate. */
export function fiscalSnapshot(inv:Stripe.Invoice):Partial<Plan>{
  const base=inv.total_excluding_tax, taxes=inv.total_taxes, issued=inv.status_transitions?.finalized_at;
  const tax=Array.isArray(taxes)?taxes.reduce((sum,row)=>sum+row.amount,0):null;
  if(!inv.number||!issued||typeof base!=="number"||typeof tax!=="number"||!Number.isSafeInteger(base)||!Number.isSafeInteger(tax)||
      base<0||tax<0||base+tax!==LAB_PLAN.total||inv.total!==LAB_PLAN.total||inv.automatic_tax?.status!=="complete"){
    if(expectedLivemode())throw new Error("Factura sin desglose fiscal verificado");
    return {};
  }
  return {fiscal_invoice_number:inv.number,fiscal_issued_at:stamp(issued),fiscal_base_minor:base,fiscal_tax_minor:tax};
}

function verifyInvoiceOwnership(inv:Stripe.Invoice,plan:Plan){
  verify(inv.livemode===expectedLivemode()&&inv.metadata?.kind===installmentMarker()&&inv.metadata.plan_id===plan.id&&asId(inv.customer)===plan.customer_id&&inv.currency==="eur","Factura ajena");
}
async function paidInvoiceIntents(stripe:Stripe,invoiceId:string){
  const payments=await stripe.invoicePayments.list({invoice:invoiceId,limit:10});
  verify(!payments.has_more,"Demasiados pagos en factura");
  return payments.data.filter(v=>v.status==="paid").map(p=>({
    id:p.payment.type==="payment_intent"?asId(p.payment.payment_intent):null,
    amount:p.amount_paid,at:p.status_transitions.paid_at,
  }));
}
export async function reconcileInvoice(stripe:Stripe,db:Store,invoiceId:string) {
  const p=await db.by("invoice_id",invoiceId);
  if(!p||p.review_reason)return;
  const inv=await stripe.invoices.retrieve(invoiceId);
  verifyInvoiceOwnership(inv,p);
  if(inv.amount_overpaid>0){await markReview(db,p.id,"invoice_overpaid");return;}
  if(inv.status==="void"||inv.status==="uncollectible") {await markReview(db,p.id,"order_void_or_uncollectible");return;}
  if(inv.status==="draft"){
    if(inv.last_finalization_error||inv.automatic_tax?.status==="requires_location_inputs"||inv.automatic_tax?.status==="failed"){
      await db.patch(p.id,{stage:"billing_review",billing_issue:"invoice_finalization_failed"},{stage:p.stage,review_reason:null});
    }
    return;
  }
  verify(inv.total===LAB_PLAN.total&&inv.amount_overpaid===0&&!inv.auto_advance,"Factura no válida");
  if(inv.status==="open"){
    // invoice.finalized is often delivered before the first payment has been attached.
    if(inv.amount_paid===0)return;
    verify(inv.amount_paid===LAB_PLAN.first&&inv.amount_remaining===LAB_PLAN.second,"Saldo no acreditado");
    if(p.stage!=="settled") {
      const paid=await paidInvoiceIntents(stripe,invoiceId);
      verify(paid.length===1&&paid[0].id===p.first_intent_id&&paid[0].amount===LAB_PLAN.first,"Primer cobro no acreditado");
      const patch:Partial<Plan>={...fiscalSnapshot(inv),stage:p.stage==="payment_failed"||(p.second_attempt_at&&inv.attempted)?"payment_failed":"scheduled",billing_issue:null};
      if(inv.status_transitions?.finalized_at)patch.invoice_finalized_at=stamp(inv.status_transitions.finalized_at);
      await db.patch(p.id,patch,{stage:p.stage,review_reason:null,second_intent_id:null});
    }
    return;
  }
  if(inv.status!=="paid")return;
  verify(inv.amount_paid===LAB_PLAN.total&&inv.amount_remaining===0,"Factura no pagada íntegramente");
  const paid=await paidInvoiceIntents(stripe,invoiceId);
  const first=paid.find(x=>x.id===p.first_intent_id&&x.amount===LAB_PLAN.first);
  const second=paid.find(x=>x.id&&x.id!==p.first_intent_id&&x.amount===LAB_PLAN.second);
  verify(paid.length===2&&first&&second?.id&&second.at&&p.customer_id,"No existen exactamente dos cobros acreditados");
  await verifiedCharge(stripe,first!.id!,LAB_PLAN.first,p.customer_id!);
  await verifiedCharge(stripe,second!.id!,LAB_PLAN.second,p.customer_id!);
  await db.patch(p.id,{...fiscalSnapshot(inv),stage:"settled",billing_issue:null,second_intent_id:second!.id,second_paid_at:stamp(second!.at!)},{review_reason:null,second_intent_id:null});
}
/** Due-only worker. Pay the remaining balance on the existing invoice; never create a
 * replacement invoice or a second checkout. Do not retry an uncertain attempt outside
 * Stripe's idempotency window; recovery uses the same invoice. */
export async function collectDue(stripe:Stripe,db:Store,plan:Plan,now=Date.now()){
  const fresh=await db.get(plan.id);
  if(!fresh||fresh.review_reason||fresh.stage!=="scheduled"||!fresh.due_at||!fresh.invoice_id||!fresh.method_id||Date.parse(fresh.due_at)>now)return false;
  if(await db.hasOrdinaryPurchase?.(fresh.user_id)){await markReview(db,fresh.id,"ordinary_purchase_exists");return false;}
  const inv=await stripe.invoices.retrieve(fresh.invoice_id);
  verifyInvoiceOwnership(inv,fresh);
  if(inv.status==="paid"){await reconcileInvoice(stripe,db,inv.id);return true;}
  verify(inv.status==="open"&&!inv.auto_advance&&inv.total===LAB_PLAN.total&&inv.amount_paid===LAB_PLAN.first&&inv.amount_remaining===LAB_PLAN.second&&inv.amount_overpaid===0&&inv.due_date===Math.floor(Date.parse(fresh.due_at)/1000),"Saldo o vencimiento del segundo pago no válido");
  const paid=await paidInvoiceIntents(stripe,inv.id);
  verify(paid.length===1&&paid[0].id===fresh.first_intent_id&&paid[0].amount===LAB_PLAN.first,"Primer pago no acreditado");
  await verifiedCharge(stripe,fresh.first_intent_id!,LAB_PLAN.first,fresh.customer_id!);
  if(fresh.second_attempt_at&&now-Date.parse(fresh.second_attempt_at)>=22*3600000){
    await db.patch(fresh.id,{stage:"payment_failed"},{review_reason:null,stage:"scheduled"});
    return false;
  }
  if(!fresh.second_attempt_at){
    const claimed=await db.patch(fresh.id,{second_attempt_at:new Date(now).toISOString()},{review_reason:null,second_attempt_at:null,stage:"scheduled"});
    if(!claimed)return false;
  }
  const current=await db.get(fresh.id);
  verify(current&&!current.review_reason&&current.stage==="scheduled","Plan bloqueado");
  try{
    await stripe.invoices.pay(inv.id,{off_session:true,payment_method:fresh.method_id},{idempotencyKey:"lab-order-collect-"+fresh.id});
  }catch(e){
    // If Stripe declined the card we allow manual recovery. A network failure
    // remains scheduled so the same idempotency key can safely reconcile.
    const latest=await stripe.invoices.retrieve(inv.id);
    if(latest.status==="paid"){await reconcileInvoice(stripe,db,inv.id);return true;}
    if(e instanceof Stripe.errors.StripeCardError){
      await db.patch(fresh.id,{stage:"payment_failed"},{review_reason:null,stage:"scheduled"});
      return false;
    }
    throw e;
  }
  await reconcileInvoice(stripe,db,inv.id);
  return true;
}
export async function blockRisk(stripe:Stripe,db:Store,piId:string,reason:string) {
  let p=await db.by("first_intent_id",piId)??await db.by("second_intent_id",piId);
  // A risk notification can arrive before the first-payment webhook. Resolve the signed
  // PaymentIntent to its Checkout Session and reservation rather than using client input.
  if(!p){
    const sessions=await stripe.checkout.sessions.list({payment_intent:piId,limit:2});
    const cs=sessions.data.find(s=>s.livemode===expectedLivemode()&&s.metadata?.kind===installmentMarker());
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
  verify(i.livemode===expectedLivemode()&&i.metadata?.kind===installmentMarker(),"No se puede modificar una factura externa");
  if(i.status==="draft")await stripe.invoices.update(i.id,{auto_advance:false});
  // A partly paid invoice cannot be voided. Leave auto-advance off; the blocked
  // plan is excluded by the worker, and fiscal rectification is manual.
  if(i.status==="open"&&i.auto_advance)await stripe.invoices.update(i.id,{auto_advance:false});
}

/** Recovery uses the existing invoice; it never creates another Checkout or charge. */
export async function recoveryLink(stripe:Stripe,plan:Plan) {
  if(plan.review_reason||plan.stage==="settled"||!plan.invoice_id||plan.stage!=="payment_failed")return null;
  const inv=await stripe.invoices.retrieve(plan.invoice_id);
  if(inv.livemode!==expectedLivemode()||inv.status!=="open"||asId(inv.customer)!==plan.customer_id||
      inv.metadata?.plan_id!==plan.id||inv.metadata.kind!==installmentMarker()||inv.currency!=="eur"||
      inv.amount_remaining!==LAB_PLAN.second||inv.amount_paid!==LAB_PLAN.first||!inv.hosted_invoice_url)return null;
  const url=new URL(inv.hosted_invoice_url);
  return url.protocol==="https:"&&url.hostname==="invoice.stripe.com"?url.href:null;
}

/** Authenticated server page already binds the plan to the current learner. The
 * provider URL is not accepted from browser input and is never exposed in lists. */
export async function invoiceDocument(stripe:Stripe,plan:Plan){
  if(plan.review_reason||!plan.first_paid_at||!plan.invoice_id)return null;
  const inv=await stripe.invoices.retrieve(plan.invoice_id);
  verifyInvoiceOwnership(inv,plan);
  if(!["open","paid"].includes(inv.status??"")||inv.total!==LAB_PLAN.total||inv.amount_paid<LAB_PLAN.first||!inv.invoice_pdf)return null;
  const url=new URL(inv.invoice_pdf);
  return url.protocol==="https:"&&url.hostname==="pay.stripe.com"?{url:url.href,number:inv.number}:null;
}
