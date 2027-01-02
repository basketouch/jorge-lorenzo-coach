import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readFile} from "node:fs/promises";
import Stripe from "stripe";
const {PGlite}=await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
const root=resolve(import.meta.dirname,"../src");
const buyer="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222";
const secret="whsec_integration_fixture",sdk=new Stripe("sk_test_integration_fixture");
const mocks={
  "next/server":'export const NextResponse={json:(body,options={})=>({body,status:options.status??200}),redirect:(url,status)=>({url:String(url),status})};export const NextRequest=class{}',
  "@/lib/supabase-server":'export const createClient=async()=>({auth:{getUser:async()=>({data:{user:{id:"'+buyer+'",email:"fixture@example.invalid",email_confirmed_at:"2027-01-01"}}})}})',
  "@/lib/course-opening":'export const openingAccess=async()=>({allowed:true,priority:false})'
};
registerHooks({resolve(specifier,ctx,next){
 if(specifier==="stripe"&&ctx.parentURL?.endsWith("/course-installments/stripe.ts"))return {url:"data:text/javascript,"+encodeURIComponent("export default class {constructor(){return globalThis.integrationStripe}}"),shortCircuit:true};
 if(specifier in mocks)return{url:"data:text/javascript,"+encodeURIComponent(mocks[specifier]),shortCircuit:true};
 if(specifier.startsWith("@/"))return{url:pathToFileURL(resolve(root,specifier.slice(2)+".ts")).href,shortCircuit:true};
 if(specifier==="./model"&&ctx.parentURL?.includes("course-installments/"))return{url:pathToFileURL(resolve(root,"lib/course-installments/model.ts")).href,shortCircuit:true};
 return next(specifier,ctx);
}});
Object.assign(process.env,{LAB_INSTALLMENTS_SANDBOX:"1",LAB_INSTALLMENTS_STRIPE_KEY:"sk_test_fixture",LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET:secret,LAB_INSTALLMENTS_TEST_PMC:"pmc_fixture",LAB_INSTALLMENTS_FIRST_PRICE:"price_first",LAB_INSTALLMENTS_TOTAL_PRICE:"price_second",NEXT_PUBLIC_SUPABASE_URL:"https://integration.invalid",LAB_INSTALLMENTS_ISOLATED_DB_URL:"https://integration.invalid",SUPABASE_SERVICE_ROLE_KEY:"test-service-key",NEXT_PUBLIC_SUPABASE_ANON_KEY:"test-anon-key"});
delete process.env.VERCEL_ENV;
const webhook=(await import("../src/app/api/installments/webhook/route.ts")).POST;
const checkout=(await import("../src/app/api/installments/checkout/route.ts")).POST;
const collect=(await import("../src/app/api/installments/collect/route.ts")).GET;
process.env.CRON_SECRET="isolated-cron-fixture";
const {planStore,fullLabEntitlement}=await import("../src/lib/course-installments/store.ts");
const {paymentSummary}=await import("../src/lib/course-installments/model.ts");
test("signed webhook → unmodified route/core/admin SDK/store → PostgreSQL → aula and one order/two receipts",async()=>{
 const pg=new PGlite(), oldFetch=globalThis.fetch;
 try{
  await pg.exec(await readFile(new URL("./course-purchase-outbox.sql",import.meta.url),"utf8"));
  await pg.exec(`insert into public.cursos values (2);
  alter table public.cursos add column slug text,add column activo boolean,add column en_venta boolean,add column fecha_apertura timestamptz,add column fecha_cierre timestamptz,add column precio integer,add column web_precio integer;
  update public.cursos set slug='laboratorio-2526',activo=true,en_venta=true,precio=24999,web_precio=24999 where id=2;
  grant select on public.cursos to service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  await pg.exec(await readFile(new URL("../installments-pilot/schema.sql",import.meta.url),"utf8"));
  // Emulate only the PostgREST HTTP boundary. Actual Supabase JS query builder,
  // actual service-role SQL and constraints; no live provider calls.
  const allowedTables=new Set(["course_installment_plans","compras","cursos"]);
  const column=k=>{assert.match(k,/^[a-z_]+$/);return '"'+k+'"'};
  let requestChain=Promise.resolve();
  globalThis.fetch=(url,init={})=>{
   const work=requestChain.then(async()=>{
    const u=new URL(String(url));assert.equal(u.origin,"https://integration.invalid");
    const table=u.pathname.split("/").pop();assert(allowedTables.has(table));
    const method=init.method??"GET",params=[],param=v=>{params.push(v);return "$"+params.length};
    const wh=[];
    for(const [k,v] of u.searchParams){
      if(["select","limit","on_conflict","order"].includes(k))continue;
      if(v==="is.null")wh.push(column(k)+" is null");else if(v.startsWith("in.(")&&v.endsWith(")"))wh.push(column(k)+" in ("+v.slice(4,-1).split(",").map(param).join(",")+")");else if(v.startsWith("lte."))wh.push(column(k)+"<="+param(v.slice(4)));else{assert(v.startsWith("eq."));wh.push(column(k)+"="+param(v.slice(3)))}
    }
    const where=wh.length?" where "+wh.join(" and "):"";
    const select=u.searchParams.get("select")??"*",cols=select==="*"?"*":select.split(",").map(column).join(",");
    let sql;
    if(method==="POST"){
      assert.equal(table,"course_installment_plans");const body=JSON.parse(init.body);
      sql="insert into public."+table+"("+Object.keys(body).map(column).join(",")+") values("+Object.values(body).map(param).join(",")+") on conflict(user_id,course_id) do nothing";
    }else if(method==="PATCH"){
      const body=JSON.parse(init.body);
      sql="update public."+table+" set "+Object.entries(body).map(([k,v])=>column(k)+"="+param(v)).join(",")+where+" returning "+cols;
    }else{
      assert(["GET","HEAD"].includes(method));sql="select "+cols+" from public."+table+where+(u.searchParams.get("limit")?" limit "+Number(u.searchParams.get("limit")):"");
    }
    await pg.exec("set role service_role");
    try{const rows=(await pg.query(sql,params)).rows;
      return new Response(method==="POST"||method==="HEAD"?null:JSON.stringify(rows),{status:method==="POST"?201:200,headers:{"Content-Type":"application/json",...(method==="HEAD"?{"Content-Range":"0-"+Math.max(0,rows.length-1)+"/"+rows.length}:{})}});
    }finally{await pg.exec("reset role")}
   });requestChain=work.catch(()=>{});return work;
  };
  const time=Math.floor(Date.now()/1000),price1="price_first",price2="price_second";
  let session,invoice,lines=[],creates=0,schedules=0;const payments=[];
  const pi=id=>({id,livemode:false,status:"succeeded",amount:id==="pi_first"?12500:12499,amount_received:id==="pi_first"?12500:12499,currency:"eur",customer:"cus_test",latest_charge:id==="pi_first"?"ch_first":"ch_second",payment_method:"pm_test",setup_future_usage:"off_session"});
  globalThis.integrationStripe={
   webhooks:sdk.webhooks,
   prices:{retrieve:async id=>({id,livemode:false,active:true,type:"one_time",currency:"eur",unit_amount:id===price1?12500:24999,tax_behavior:"inclusive",product:"prod_test"})},
   paymentMethodConfigurations:{retrieve:async()=>({active:true,livemode:false,card:{available:true}})},
   checkout:{sessions:{create:async p=>{session={id:"cs_test_fixture",livemode:false,url:"https://checkout.stripe.com/test",status:"open",payment_status:"unpaid",automatic_tax:{enabled:false},invoice:null,mode:"payment",amount_total:12500,currency:"eur",customer:"cus_test",payment_intent:"pi_first",metadata:p.metadata,client_reference_id:p.client_reference_id};return session},retrieve:async()=>session,listLineItems:async()=>({data:[{quantity:1,price:{id:price1}}],has_more:false})}},
   paymentIntents:{retrieve:async id=>pi(id)},charges:{retrieve:async id=>({livemode:false,paid:true,captured:true,amount:id==="ch_first"?12500:12499,amount_refunded:0,disputed:false,created:time})},
   paymentMethods:{retrieve:async()=>({livemode:false,type:"card",customer:"cus_test"})},
   invoices:{create:async p=>{creates++;invoice={id:"in_second",livemode:false,customer:p.customer,metadata:p.metadata,status:"draft",auto_advance:false,currency:"eur",total:0,amount_due:0,collection_method:"send_invoice",default_payment_method:p.default_payment_method,automatic_tax:{status:"complete"},due_date:p.due_date,amount_paid:0,amount_remaining:24999,amount_overpaid:0};return invoice},retrieve:async()=>invoice,listLineItems:async()=>({data:lines,has_more:false}),finalizeInvoice:async(id,p)=>{schedules++;invoice.status="open";return invoice},attachPayment:async()=>{invoice.amount_paid=12500;invoice.amount_remaining=12499;payments.push({status:"paid",amount_paid:12500,payment:{type:"payment_intent",payment_intent:"pi_first"},status_transitions:{paid_at:time}});return invoice},pay:async(id,params,options)=>{assert.equal(id,invoice.id);assert.equal(params.off_session,true);assert.equal(invoice.amount_remaining,12499);assert.match(options.idempotencyKey,/lab-order-collect-/);invoice.status="paid";invoice.amount_paid=24999;invoice.amount_remaining=0;payments.push({status:"paid",amount_paid:12499,payment:{type:"payment_intent",payment_intent:"pi_second"},status_transitions:{paid_at:time}});return invoice}},
   invoiceItems:{create:async()=>{lines.push({amount:24999});invoice.total=24999;invoice.amount_due=24999;return {id:"ii_test"}}},
   invoicePayments:{list:async()=>({data:payments,has_more:false})}
  };
  const order={nextUrl:new URL("https://integration.invalid/api/installments/checkout"),headers:{get:k=>k==="origin"?"https://integration.invalid":null},formData:async()=>new Map([["consent","lab-2-cobros-v1"]])};
  const event=async(type,obj)=>{
   const payload=JSON.stringify({id:"evt_fixture",object:"event",type,data:{object:obj},livemode:false});
   return webhook({text:async()=>payload,headers:{get:k=>k==="stripe-signature"?sdk.webhooks.generateTestHeaderString({payload,secret}):null}});
  };
  async function access(id){
   await pg.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${id}',false)`);
   try{return (await pg.query("select public.tiene_acceso(2) as allowed")).rows[0].allowed}finally{await pg.exec("reset role")}
  }
  assert.equal((await checkout(order)).status,303);
  assert.equal(await access(buyer),false);
  assert.equal(await fullLabEntitlement(buyer,2),false);
  session.status="complete";session.payment_status="paid";
  assert.equal((await event("checkout.session.completed",session)).status,200);
  assert.equal((await event("checkout.session.completed",session)).status,200);
  let p=await planStore().byUser(buyer);assert.equal(p.stage,"scheduled");
  assert.equal(await access(buyer),true);assert.equal(await access(other),false);assert.equal(await fullLabEntitlement(buyer,2),false);
  assert.equal(paymentSummary(p).receivedMinor,12500);
  assert.deepEqual([creates,schedules,lines.length],[1,1,1]);
  // Simulated passage of 30 days in the isolated database, no live scheduler.
  const cron={headers:{get:k=>k==="authorization"?"Bearer isolated-cron-fixture":null}};
  assert.equal((await collect({headers:{get:()=>null}})).status,401);
  assert.equal((await collect(cron)).body.processed,0);
  await pg.exec("update course_installment_plans set first_paid_at=now()-interval '721 hours',due_at=now()-interval '1 hour'");
  p=await planStore().byUser(buyer);invoice.due_date=Math.floor(Date.parse(p.due_at)/1000);
  assert.equal((await collect(cron)).status,200);
  assert.equal((await collect(cron)).body.processed,0);
  assert.equal((await event("invoice.paid",invoice)).status,200);
  assert.equal((await event("invoice.paid",invoice)).status,200);
  p=await planStore().byUser(buyer);assert.equal(p.stage,"settled");assert.equal(await fullLabEntitlement(buyer,2),true);
  assert.equal(await access(buyer),true);assert.equal(await access(other),false);
  const receipts=(await pg.query("select installment,gross_minor from course_installment_cash_ledger order by installment")).rows;
  assert.deepEqual(receipts,[{installment:1,gross_minor:12500},{installment:2,gross_minor:12499}]);
  const sales=(await pg.query("select count(*)::int as n,sum(confirmed_gross_minor)::int as gross from course_installment_order_reconciliation")).rows;
  assert.deepEqual(sales,[{n:1,gross:24999}]);
  assert.equal((await pg.query("select count(*)::int as n from compras where curso_id=2")).rows[0].n,0);
 }finally{globalThis.fetch=oldFetch;await pg.close()}
});
