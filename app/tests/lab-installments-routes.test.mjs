import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import Stripe from "stripe";
const sdk=new Stripe("sk_test_fixture_only");
const secret="whsec_fixture_only";
const flags={enabled:false,calls:[],signedIn:true,hasPurchase:false,courseOpen:true};
globalThis.__labFixtures=flags;globalThis.__labSDK=sdk;
const root=resolve(import.meta.dirname,"../src");
const mocks={
  "next/server":`export const NextResponse={json:(body,options={})=>({body,status:options.status??200}),redirect:(url,status)=>({url:String(url),status})};export const NextRequest=class{}`,
  "@/lib/course-installments/model":`export const sandboxEnabled=()=>globalThis.__labFixtures.enabled,installmentsProcessingEnabled=()=>globalThis.__labFixtures.enabled,installmentsSalesEnabled=()=>globalThis.__labFixtures.enabled,expectedLivemode=()=>false,installmentMarker=()=>"lab_two_payments_test",installmentWebhookSecret=()=>process.env.LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET,LAB_PLAN={courseId:2,slug:"laboratorio-2526",total:24999},MARKER="lab_two_payments_test",TERMS_VERSION="lab-2-cobros-v1",asId=x=>typeof x==="string"?x:x?.id;`,
  "@/lib/course-installments/store":`export const planStore=()=>({reserve:async id=>({id})})`,
  "@/lib/course-installments/stripe":`const f=globalThis.__labFixtures;export const sandboxStripe=()=>globalThis.__labSDK,pilotPrices=()=>({first:"price_1",second:"price_2"}),registerFirst=async (_,s,id)=>f.calls.push(["first",id]),reconcileInvoice=async (_,s,id)=>f.calls.push(["second",id]),blockRisk=async (_,s,id,reason)=>f.calls.push(["risk",id,reason]),startCheckout=async(_,s,p,email,origin)=>{f.calls.push(["start",p.id,email,origin]);return "https://checkout.stripe.com/test";}`,
  "@/lib/supabase-server":`export const createClient=async()=>({auth:{getUser:async()=>({data:{user:globalThis.__labFixtures.signedIn?{id:"owner",email:"owner@example.invalid",email_confirmed_at:"2027-01-01"}:null}})}})`,
  "@/lib/supabase-admin":`const f=globalThis.__labFixtures;export const createAdminClient=()=>({from:t=>({select(){return this},eq(){return this},async maybeSingle(){return {data:{id:2,slug:"laboratorio-2526",activo:true,en_venta:f.courseOpen,precio:24999,web_precio:24999},error:null}},async limit(){return {data:f.hasPurchase?[{id:1}]:[],error:null}}})})`,
  "@/lib/course-opening":`export const openingAccess=async()=>({allowed:true,priority:false})`
};
registerHooks({resolve(specifier,ctx,next){if(specifier in mocks)return{url:"data:text/javascript,"+encodeURIComponent(mocks[specifier]),shortCircuit:true};if(specifier.startsWith("@/"))return{url:pathToFileURL(resolve(root,specifier.slice(2)+".ts")).href,shortCircuit:true};return next(specifier,ctx)}});
const webhook=(await import("../src/app/api/installments/webhook/route.ts")).POST;
const checkout=(await import("../src/app/api/installments/checkout/route.ts")).POST;
process.env.LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET=secret;
const event=(type,object,live=false)=>({id:"evt_fixture",object:"event",type,data:{object},livemode:live});
const req=(e,valid=true)=>{
  const payload=JSON.stringify(e),sig=sdk.webhooks.generateTestHeaderString({payload,secret:valid?secret:"whsec_bad"});
  return {text:async()=>payload,headers:{get:k=>k==="stripe-signature"?sig:null}};
};
const order=(consent=true,origin="https://test.invalid")=>({nextUrl:new URL("https://test.invalid/api/installments/checkout"),headers:{get:k=>k==="origin"?origin:null},formData:async()=>new Map(consent?[["consent","lab-2-cobros-v1"]]:[])});
test("pilot route unavailable by default, signature and livemode checks",async()=>{
 const e=event("checkout.session.completed",{id:"cs_test_one",metadata:{kind:"lab_two_payments_test"}});
 assert.equal((await webhook(req(e))).status,404);
 flags.enabled=true;flags.calls=[];
 assert.equal((await webhook(req(e,false))).status,401);
 assert.equal((await webhook(req({...e,livemode:true}))).status,403);
 assert.equal(flags.calls.length,0);
 assert.equal((await webhook(req(e))).status,200);
 assert.deepEqual(flags.calls,[["first","cs_test_one"]]);
});
test("actual webhook routes known lifecycle events only",async()=>{
 flags.enabled=true;flags.calls=[];
 await webhook(req(event("checkout.session.completed",{id:"cs_test_standard",metadata:{slug:"scouting"}})));
 await webhook(req(event("invoice.finalization_failed",{id:"in_second"})));
 await webhook(req(event("invoice.finalized",{id:"in_second"})));
 await webhook(req(event("invoice.paid",{id:"in_second"})));
 await webhook(req(event("charge.refunded",{payment_intent:"pi_first"})));
 assert.deepEqual(flags.calls,[["second","in_second"],["second","in_second"],["second","in_second"],["risk","pi_first","charge.refunded"]]);
});
test("actual checkout route requires explicit consent, origin and verified user; approved existing purchases protected",async()=>{
 flags.enabled=false;assert.equal((await checkout(order())).status,404);
 flags.enabled=true;flags.calls=[];
 assert.equal((await checkout(order(false))).status,400);
 assert.equal((await checkout(order(true,"https://wrong.invalid"))).status,403);
 flags.signedIn=false;assert.equal((await checkout(order())).status,303);
 flags.signedIn=true;flags.hasPurchase=true;assert.equal((await checkout(order())).status,409);
 flags.hasPurchase=false;flags.courseOpen=false;assert.equal((await checkout(order())).status,409);
 assert.equal(flags.calls.length,0);
 flags.courseOpen=true;assert.equal((await checkout(order())).url,"https://checkout.stripe.com/test");
 assert.deepEqual(flags.calls,[["start","owner","owner@example.invalid","https://test.invalid"]]);
});
