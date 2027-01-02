import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
registerHooks({resolve(specifier,ctx,next){
  if(ctx.parentURL?.includes("course-installments/")&&specifier==="./model")return {url:pathToFileURL(resolve(import.meta.dirname,"../src/lib/course-installments/model.ts")).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const {LAB_PLAN,MARKER,TERMS_VERSION,sandboxEnabled,accessAllowed,paymentSummary,dueFromFirstPaid}=await import("../src/lib/course-installments/model.ts");
const {startCheckout,registerFirst,reconcileInvoice,blockRisk,collectDue}=await import("../src/lib/course-installments/stripe.ts");
const now=Math.floor(Date.now()/1000);
const prices={first:"price_first",second:"price_second",configuration:"pmc_fixture"};
const paidAt=new Date(now*1000).toISOString();
const details={kind:MARKER,plan_id:"uid",terms:TERMS_VERSION};
function fixtures(live=false){
  const fixtureDetails={...details,kind:live?"lab_two_payments_v1":MARKER};
  let plan={id:"uid",user_id:"buyer",course_id:2,stage:"reserved",checkout_id:null,first_intent_id:null,customer_id:null,method_id:null,invoice_id:null,second_intent_id:null,first_paid_at:null,second_paid_at:null,due_at:null,review_reason:null,second_attempt_at:null,created_at:paidAt};
  const calls=[],keys=new Map();
  const copy=x=>structuredClone(x);
  const db={
    get:async id=>id==="uid"?copy(plan):null,
    by:async (field,value)=>plan[field]===value?copy(plan):null,
    patch:async (id,updates,expected={})=>{
      if(id!==plan.id||Object.entries(expected).some(([k,v])=>plan[k]!==v))return null;
      plan={...plan,...updates};return copy(plan);
    }
  };
  const session={id:"cs_test_one",livemode:live,url:"https://checkout.stripe.com/test",status:"open",mode:"payment",payment_status:"unpaid",automatic_tax:{enabled:false},invoice:null,amount_total:12500,currency:"eur",metadata:fixtureDetails,client_reference_id:"uid",customer:"cus_test",payment_intent:"pi_first"};
  const first={id:"pi_first",livemode:live,status:"succeeded",amount:12500,amount_received:12500,currency:"eur",customer:"cus_test",latest_charge:"ch_first",payment_method:"pm_test",setup_future_usage:"off_session"};
  const second={...first,id:"pi_second",amount:12499,amount_received:12499,latest_charge:"ch_second"};
  const charges={ch_first:{livemode:live,paid:true,captured:true,amount:12500,amount_refunded:0,disputed:false,created:now},ch_second:{livemode:live,paid:true,captured:true,amount:12499,amount_refunded:0,disputed:false,created:now+30*86400}};
  const invoice={id:"in_second",livemode:live,customer:"cus_test",metadata:fixtureDetails,status:"draft",auto_advance:false,automatically_finalizes_at:null,currency:"eur",total:0,amount_due:0,collection_method:"send_invoice",default_payment_method:"pm_test",amount_paid:0,amount_remaining:24999,amount_overpaid:0,automatic_tax:{status:"complete"},attempted:false,number:"LAB-001",total_excluding_tax:20660,total_taxes:[{amount:4339}]};
  const lines=[];
  const firstPayment={status:"paid",amount_paid:12500,payment:{type:"payment_intent",payment_intent:"pi_first"},invoice:"in_second",status_transitions:{paid_at:now}};
  const invoicePayment={status:"paid",amount_paid:12499,payment:{type:"payment_intent",payment_intent:"pi_second"},invoice:"in_second",status_transitions:{paid_at:now+30*86400}};
  const once=(key,args,fn)=>{
    if(keys.has(key)){assert.deepEqual(keys.get(key),args);return;}
    keys.set(key,copy(args));fn();
  };
  const stripe={
    paymentMethodConfigurations:{retrieve:async()=>({active:true,livemode:live,card:{available:true}})},
    prices:{retrieve:async id=>({id,livemode:live,active:true,type:"one_time",currency:"eur",unit_amount:id===prices.first?12500:24999,tax_behavior:"inclusive",product:"prod_lab"})},
    checkout:{sessions:{
      create:async (params,opt)=>{once(opt.idempotencyKey,params,()=>calls.push(["checkout",params]));return copy(session);},
      retrieve:async()=>copy(session),list:async ({payment_intent})=>({data:payment_intent==="pi_first"?[copy(session)]:[],has_more:false}),
      listLineItems:async()=>({data:[{quantity:1,price:{id:prices.first}}],has_more:false})
    }},
    paymentIntents:{retrieve:async id=>copy(id==="pi_first"?first:second)},
    paymentMethods:{retrieve:async()=>({livemode:live,customer:"cus_test",type:"card"})},
    charges:{retrieve:async id=>copy(charges[id])},
    invoices:{
      create:async (params,opt)=>{once(opt.idempotencyKey,params,()=>{calls.push(["invoice",params]);invoice.due_date=params.due_date;});return copy(invoice);},
      retrieve:async()=>copy(invoice),
      listLineItems:async()=>({data:copy(lines),has_more:false}),
      update:async (_id,params,opt)=>{
        if(opt)once(opt.idempotencyKey,params,()=>{calls.push(["schedule",params]);Object.assign(invoice,params)});
        else {calls.push(["disable",params]);Object.assign(invoice,params);}
        return copy(invoice);
      },
      finalizeInvoice:async(_id,params,opt)=>{once(opt.idempotencyKey,params,()=>{calls.push(["finalize",params]);invoice.status="open";invoice.status_transitions={finalized_at:now};});return copy(invoice)},
      attachPayment:async(_id,params,opt)=>{once(opt.idempotencyKey,params,()=>{calls.push(["attach",params]);invoice.amount_paid=12500;invoice.amount_remaining=12499;});return copy(invoice)},
      pay:async(_id,params,opt)=>{once(opt.idempotencyKey,params,()=>{calls.push(["collect",params]);pay();});return copy(invoice)},
      voidInvoice:async()=>{calls.push(["void"]);invoice.status="void";return copy(invoice)}
    },
    invoiceItems:{create:async(params,opt)=>{once(opt.idempotencyKey,params,()=>{calls.push(["item",params]);lines.push({amount:24999});invoice.total=24999;invoice.amount_due=24999});return {id:"ii_1"}}},
    invoicePayments:{list:async()=>({data:invoice.status==="paid"?[copy(firstPayment),copy(invoicePayment)]:invoice.amount_paid===12500?[copy(firstPayment)]:[],has_more:false})}
  };
  async function checkout(){
    await startCheckout(stripe,db,await db.get("uid"),"test@example.invalid","https://test.invalid",prices);
    session.status="complete";session.payment_status="paid";
  }
  async function schedule(){await checkout();await registerFirst(stripe,db,session.id,prices);}
  function pay(){invoice.status="paid";invoice.amount_paid=24999;invoice.amount_remaining=0;}
  return {stripe,db,calls,session,first,second,invoice,invoicePayment,charges,lines,checkout,schedule,pay};
}
test("fixed exact cents, first + second, 30 days, safe sandbox guard",()=>{
  assert.equal(LAB_PLAN.first+LAB_PLAN.second,LAB_PLAN.total);
  assert.equal(dueFromFirstPaid(now)-now,30*86400);
  const env={LAB_INSTALLMENTS_SANDBOX:"1",LAB_INSTALLMENTS_STRIPE_KEY:"sk_test_fixture",LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET:"whsec_fixture",LAB_INSTALLMENTS_TEST_PMC:"pmc_A",LAB_INSTALLMENTS_FIRST_PRICE:"price_A",LAB_INSTALLMENTS_TOTAL_PRICE:"price_B",NEXT_PUBLIC_SUPABASE_URL:"https://fake.supabase.co",LAB_INSTALLMENTS_ISOLATED_DB_URL:"https://fake.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"fixture",NEXT_PUBLIC_SUPABASE_ANON_KEY:"fixture"};
  assert.equal(sandboxEnabled(env),true);
  for(const bad of [{VERCEL_ENV:"production"},{LAB_INSTALLMENTS_STRIPE_KEY:"sk_live_fixture"},{LAB_INSTALLMENTS_ISOLATED_DB_URL:"https://other.supabase.co"},{NEXT_PUBLIC_SUPABASE_URL:"https://otsbpiukzftacmvmkajy.supabase.co",LAB_INSTALLMENTS_ISOLATED_DB_URL:"https://otsbpiukzftacmvmkajy.supabase.co"},{LAB_INSTALLMENTS_SANDBOX:"0"}])
    assert.equal(sandboxEnabled({...env,...bad}),false);
});
test("checkout is idempotent and contains authorization, no subscription",async()=>{
  const f=fixtures();
  const {stripe,db}=f;
  const p=await db.get("uid");
  await startCheckout(stripe,db,p,"test@example.invalid","https://test.invalid",prices);
  await startCheckout(stripe,db,await db.get("uid"),"test@example.invalid","https://test.invalid",prices);
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][1].mode,"payment");
  assert.equal(f.calls[0][1].payment_intent_data.setup_future_usage,"off_session");
  assert.equal(f.calls[0][1].adaptive_pricing.enabled,false);assert.equal(f.calls[0][1].automatic_tax.enabled,false);assert.equal(f.calls[0][1].invoice_creation.enabled,false);
});
test("unpaid session and wrong first amount cannot grant or create second invoice",async()=>{
  const f=fixtures();await f.checkout();f.session.payment_status="unpaid";
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  assert.equal((await f.db.get("uid")).stage,"reserved");
  f.session.payment_status="paid";f.session.amount_total=12499;
  await assert.rejects(registerFirst(f.stripe,f.db,f.session.id,prices));
  assert.equal(f.calls.length,1);
});
test("one full invoice with first payment attached and due date exactly 30 days; replay no third",async()=>{
  const f=fixtures();await f.schedule();
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  const p=await f.db.get("uid");assert.equal(p.stage,"scheduled");
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,1);
  assert.equal(f.calls.filter(x=>x[0]==="item").length,1);
  assert.equal(f.calls.filter(x=>x[0]==="finalize").length,1);assert.equal(f.calls.filter(x=>x[0]==="attach").length,1);
  assert.equal(f.invoice.due_date,now+30*86400);assert.equal(f.invoice.amount_paid,12500);assert.equal(f.invoice.amount_remaining,12499);
  assert.equal(f.calls[1][1].auto_advance,false);
  assert.equal(f.calls[1][1].collection_method,"send_invoice");
  assert.equal(f.calls[1][1].subscription,undefined);
  assert.equal(paymentSummary(p).receivedMinor,12500);
  assert.equal(paymentSummary(p).outstandingMinor,12499);
  assert(accessAllowed(p,now*1000));
  assert(!accessAllowed(p,(now+37*86400)*1000));
});
test("second payment failure never completes, grace expires, verified payment restores permanently",async()=>{
  const f=fixtures();await f.schedule();
  f.invoice.status="open";f.invoice.attempted=true;await f.db.patch("uid",{second_attempt_at:new Date().toISOString()});
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  let p=await f.db.get("uid");assert.equal(p.stage,"payment_failed");
  assert(!accessAllowed(p,(now+38*86400)*1000));
  f.pay();await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  p=await f.db.get("uid");assert.equal(p.stage,"settled");assert(accessAllowed(p,(now+500*86400)*1000));
  assert.equal(paymentSummary(p).outstandingMinor,0);
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,1);
});
test("invalid second payment amount, payment credit or refund cannot settle",async()=>{
  const f=fixtures();await f.schedule();f.pay();f.invoice.amount_paid=24998;
  await assert.rejects(reconcileInvoice(f.stripe,f.db,f.invoice.id));
  f.invoice.amount_paid=24999;f.invoicePayment.payment.type="payment_record";
  await assert.rejects(reconcileInvoice(f.stripe,f.db,f.invoice.id));
  f.invoicePayment.payment.type="payment_intent";f.charges.ch_second.amount_refunded=100;
  await assert.rejects(reconcileInvoice(f.stripe,f.db,f.invoice.id));
  assert.notEqual((await f.db.get("uid")).stage,"settled");
});
test("reversal stops scheduled second charge and blocks conditional access, replay doesn't resume",async()=>{
  const f=fixtures();await f.schedule();f.charges.ch_first.amount_refunded=12500;
  await blockRisk(f.stripe,f.db,"pi_first","charge.refunded");
  const p=await f.db.get("uid");assert.equal(p.stage,"review");assert(!accessAllowed(p));
  assert.equal(f.invoice.auto_advance,false);
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  assert.equal(f.calls.filter(x=>x[0]==="finalize").length,1);assert.equal(f.calls.filter(x=>x[0]==="attach").length,1);
});
test("risk before checkout webhook is remembered, no new invoice",async()=>{
  const f=fixtures();await f.checkout();
  await blockRisk(f.stripe,f.db,"pi_first","charge.dispute.created");
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  assert.equal((await f.db.get("uid")).stage,"review");
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,0);
});
test("risk on later invoice before invoice.paid uses provider object graph",async()=>{
  const f=fixtures();await f.schedule();f.pay();
  await blockRisk(f.stripe,f.db,"pi_second","radar.early_fraud_warning.created");
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  assert.equal((await f.db.get("uid")).stage,"review");
});
test("late webhook cannot schedule date in past or create replacement invoice",async()=>{
  const f=fixtures();await f.checkout();f.charges.ch_first.created=now-31*86400;
  await assert.rejects(registerFirst(f.stripe,f.db,f.session.id,prices));
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,0);
});
test("invoice finalization failure preserves temporary access and retries only the same invoice",async()=>{
  const f=fixtures();await f.schedule();
  f.invoice.status="draft";f.invoice.last_finalization_error={code:"customer_tax_location_invalid"};
  f.invoice.automatic_tax={status:"requires_location_inputs"};
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  let p=await f.db.get("uid");
  assert.equal(p.stage,"billing_review");assert.equal(p.billing_issue,"invoice_finalization_failed");
  assert.equal(paymentSummary(p).needsReview,true);
  assert(accessAllowed(p,(now+45*86400)*1000));
  await registerFirst(f.stripe,f.db,f.session.id,prices);
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,1);
  // Same invoice is issued after the supplier resolves the location.
  f.invoice.last_finalization_error=null;f.invoice.automatic_tax={status:"complete"};
  f.invoice.status="open";f.invoice.attempted=true;await f.db.patch("uid",{second_attempt_at:new Date().toISOString()});f.invoice.status_transitions={finalized_at:now+45*86400};
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  p=await f.db.get("uid");assert.equal(p.stage,"payment_failed");assert.equal(p.billing_issue,null);
  assert(accessAllowed(p,(now+51*86400)*1000));assert(!accessAllowed(p,(now+52*86400)*1000));
  f.pay();await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  p=await f.db.get("uid");assert.equal(p.stage,"settled");assert(accessAllowed(p,(now+500*86400)*1000));
  // A stale finalization event retrieves the canonical paid invoice: no downgrade.
  await reconcileInvoice(f.stripe,f.db,f.invoice.id);
  assert.equal((await f.db.get("uid")).stage,"settled");
  assert.equal(f.calls.filter(x=>x[0]==="invoice").length,1);
});

test("due worker cannot charge early, collects only balance on same invoice, replay cannot charge again",async()=>{
 const f=fixtures();await f.schedule();
 const p=await f.db.get("uid");
 assert.equal(await collectDue(f.stripe,f.db,p,now*1000),false);
 assert.equal(f.calls.filter(x=>x[0]==="collect").length,0);
 assert.equal(await collectDue(f.stripe,f.db,p,(now+30*86400)*1000),true);
 assert.equal((await f.db.get("uid")).stage,"settled");
 assert.equal(f.calls.filter(x=>x[0]==="collect").length,1);
 assert.equal(await collectDue(f.stripe,f.db,p,(now+31*86400)*1000),false);
 assert.equal(f.calls.filter(x=>x[0]==="collect").length,1);
});
test("due worker refuses wrong remaining balance and does not retry unknown attempt beyond idempotency window",async()=>{
 const f=fixtures();await f.schedule();
 const p=await f.db.get("uid");
 f.invoice.amount_remaining=12500;
 await assert.rejects(collectDue(f.stripe,f.db,p,(now+30*86400)*1000));
 f.invoice.amount_remaining=12499;
 await f.db.patch("uid",{second_attempt_at:new Date((now+30*86400)*1000).toISOString()});
 assert.equal(await collectDue(f.stripe,f.db,p,(now+31*86400)*1000),false);
 assert.equal((await f.db.get("uid")).stage,"payment_failed");
 assert.equal(f.calls.filter(x=>x[0]==="collect").length,0);
});

test("live configuration fail closed: exact production DB, restricted live key, separate switches",async()=>{
 const {liveSchemaReady,liveProcessingEnabled,installmentsSalesEnabled,installmentsSchemaReady,expectedLivemode,installmentMarker}=await import("../src/lib/course-installments/model.ts");
 const e={VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://otsbpiukzftacmvmkajy.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"fixture",NEXT_PUBLIC_SUPABASE_ANON_KEY:"fixture",LAB_INSTALLMENTS_LIVE_SCHEMA_READY:"1",LAB_INSTALLMENTS_LIVE_PROCESSING:"1",LAB_INSTALLMENTS_LIVE_STRIPE_KEY:"rk_live_fixture",LAB_INSTALLMENTS_LIVE_WEBHOOK_SECRET:"whsec_fixture",LAB_INSTALLMENTS_LIVE_PMC:"pmc_fixture",LAB_INSTALLMENTS_LIVE_FIRST_PRICE:"price_first",LAB_INSTALLMENTS_LIVE_TOTAL_PRICE:"price_total"};
 assert.equal(liveSchemaReady(e),true);assert.equal(liveProcessingEnabled(e),true);assert.equal(expectedLivemode(e),true);
 assert.equal(installmentMarker(e),"lab_two_payments_v1");assert.equal(installmentsSalesEnabled(e),false);
 assert.equal(installmentsSalesEnabled({...e,LAB_INSTALLMENTS_LIVE_SALES:"1"}),true);
 assert.equal(installmentsSchemaReady({...e,LAB_INSTALLMENTS_LIVE_PROCESSING:"0"}),true);
 for(const bad of [{VERCEL_ENV:"preview"},{NEXT_PUBLIC_SUPABASE_URL:"https://zezvxjrjpufvpqneafhr.supabase.co"},{LAB_INSTALLMENTS_LIVE_STRIPE_KEY:"sk_live_fixture"},{LAB_INSTALLMENTS_LIVE_STRIPE_KEY:"rk_test_fixture"},{LAB_INSTALLMENTS_LIVE_SCHEMA_READY:"0"},{LAB_INSTALLMENTS_SANDBOX:"1"}]){
   assert.equal(liveProcessingEnabled({...e,...bad}),false);assert.equal(installmentsSalesEnabled({...e,...bad,LAB_INSTALLMENTS_LIVE_SALES:"1"}),false);
 }
});
test("fiscal document snapshot uses provider total and tax, not estimate",async()=>{
 const {fiscalSnapshot}=await import("../src/lib/course-installments/stripe.ts");
 const inv={number:"LAB-001",total:24999,total_excluding_tax:20660,total_taxes:[{amount:4339}],status_transitions:{finalized_at:now},automatic_tax:{status:"complete"}};
 assert.deepEqual(fiscalSnapshot(inv),{fiscal_invoice_number:"LAB-001",fiscal_issued_at:new Date(now*1000).toISOString(),fiscal_base_minor:20660,fiscal_tax_minor:4339});
 assert.deepEqual(fiscalSnapshot({...inv,total_excluding_tax:20661}),{});
});
test("conventional independent purchase stops deferred collection and records captured first without more charge",async()=>{
 const f=fixtures();await f.checkout();f.db.hasOrdinaryPurchase=async()=>true;
 await registerFirst(f.stripe,f.db,f.session.id,prices);
 const p=await f.db.get("uid");assert.equal(p.stage,"review");assert.equal(p.review_reason,"ordinary_purchase_exists");assert.equal(p.first_intent_id,"pi_first");
 assert.equal(f.calls.filter(x=>x[0]==="invoice").length,0);
 const g=fixtures();await g.schedule();g.db.hasOrdinaryPurchase=async()=>true;
 assert.equal(await collectDue(g.stripe,g.db,await g.db.get("uid"),(now+30*86400)*1000),false);
 assert.equal((await g.db.get("uid")).stage,"review");
 assert.equal(g.calls.filter(x=>x[0]==="collect").length,0);
});
test("expired verified unpaid checkout is restartable, old session cannot be reused",async()=>{
 const f=fixtures();await f.checkout();
 await f.db.patch("uid",{checkout_generation:0});
 f.session.status="expired";f.session.payment_status="unpaid";f.session.payment_intent=null;
 const old=f.stripe.checkout.sessions.create;f.stripe.checkout.sessions.create=async(params,opt)=>{const cs=await old(params,opt);return{...cs,id:"cs_test_next",status:"open",payment_status:"unpaid",url:"https://checkout.stripe.com/new"}};
 const url=await startCheckout(f.stripe,f.db,await f.db.get("uid"),"test@example.invalid","https://test.invalid",prices);
 assert.equal(url,"https://checkout.stripe.com/new");assert.equal((await f.db.get("uid")).checkout_id,"cs_test_next");assert.equal((await f.db.get("uid")).checkout_generation,1);
});

test("production-mode lifecycle mocked end-to-end: live marker and fiscal invoice, no real calls",async()=>{
 const entries={VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://otsbpiukzftacmvmkajy.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"fixture",NEXT_PUBLIC_SUPABASE_ANON_KEY:"fixture",LAB_INSTALLMENTS_LIVE_SCHEMA_READY:"1",LAB_INSTALLMENTS_LIVE_PROCESSING:"1",LAB_INSTALLMENTS_LIVE_STRIPE_KEY:"rk_live_fixture",LAB_INSTALLMENTS_LIVE_WEBHOOK_SECRET:"whsec_fixture",LAB_INSTALLMENTS_LIVE_PMC:"pmc_fixture",LAB_INSTALLMENTS_LIVE_FIRST_PRICE:"price_first",LAB_INSTALLMENTS_LIVE_TOTAL_PRICE:"price_second"};
 const previous=Object.fromEntries(Object.keys(entries).map(k=>[k,process.env[k]]));Object.assign(process.env,entries);
 try{
   const f=fixtures(true);await f.schedule();
   const p=await f.db.get("uid");
   assert.equal(p.fiscal_invoice_number,"LAB-001");assert.equal(p.fiscal_base_minor,20660);assert.equal(p.fiscal_tax_minor,4339);
   assert.equal(f.calls[0][1].metadata.kind,"lab_two_payments_v1");
   assert(!f.calls[0][1].custom_text.submit.message.includes("PRUEBA"));
   const testMode=fixtures(false);await assert.rejects(testMode.checkout());
   assert.equal(await collectDue(f.stripe,f.db,p,(now+30*86400)*1000),true);
   assert.equal((await f.db.get("uid")).stage,"settled");
   assert.equal(f.calls.filter(x=>x[0]==="collect").length,1);
 }finally{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

test("verified invoice overpayment is flagged, never treated as another sale or silently refunded",async()=>{
 const f=fixtures();await f.schedule();f.pay();f.invoice.amount_overpaid=12499;
 await reconcileInvoice(f.stripe,f.db,f.invoice.id);
 assert.equal((await f.db.get("uid")).review_reason,"invoice_overpaid");
});
test("private read-only finance header requires exactly the configured random secret",async()=>{
 const {authorizeFinance}=await import("../src/lib/course-installments/finance-auth.ts");
 const key="a".repeat(64);assert.equal(authorizeFinance(key,key),true);
 assert.equal(authorizeFinance(null,key),false);assert.equal(authorizeFinance(key,undefined),false);
 assert.equal(authorizeFinance("b".repeat(64),key),false);assert.equal(authorizeFinance("a","a"),false);
});
