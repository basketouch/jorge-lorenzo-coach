import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {randomBytes} from "node:crypto";
import StripeSDK from "stripe";
// Cryptographic signature from the real Stripe SDK; no API call or real credential.
const fixtureSecret="whsec_local_fixture_only";
const signatureSdk=new StripeSDK("sk_test_fixture_only");
process.env.STRIPE_WEBHOOK_SECRET=fixtureSecret;
globalThis.__verifyGiftStripe=(body,sig,secret)=>signatureSdk.webhooks.constructEvent(body,sig,secret);
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";

const f={calls:[],user:null,internal:false,offer:{estado:"disponible",precio:12000,url:"https://buy.stripe.com/fixture"},access:{allowed:true,priority:false},course:{id:6,titulo:"Scouting",activo:true,en_venta:true},verify:true,validSignature:true,intent:null,gift:null,payment:null,rpcResult:null};
globalThis.__giftFixture=f;
const root=resolve(import.meta.dirname,"../src");
const aliases=["course-gifts","course-gift-token"];
const stubs={
  "next/server":`export const NextResponse={json:(body,options={})=>({body,status:options.status??200,headers:options.headers}),redirect:(url,status)=>({url:String(url),status,headers:new Map()})};export const NextRequest=class{}`,
  "stripe":`export default class Stripe{webhooks={constructEvent:(body,sig,secret)=>globalThis.__verifyGiftStripe(body,sig,secret)};checkout={sessions:{retrieve:async()=>globalThis.__giftFixture.canonicalSession??globalThis.__giftFixture.payment.data.object,list:async()=>({data:globalThis.__giftFixture.refundSessions??[],has_more:false})}}}`,
  "@/lib/admin-test":"export const isInternalTest=async()=>globalThis.__giftFixture.internal",
  "@/lib/course-opening":"export const openingAccess=async()=>globalThis.__giftFixture.access",
  "@/lib/scouting-payment-links":`const f=globalThis.__giftFixture; export const SCOUTING_ID=6,SCOUTING_SLUG="scouting-del-analisis-al-plan-de-partido",scoutingOffer=async()=>f.offer,scoutingSession=s=>s.payment_link==="plink_regular"?{price:12000}:undefined,verifyScoutingPayment=async()=>f.verify,isScoutingPrice=()=>false;`,
  "@/lib/scouting-source":`export const scoutingAttribution=()=>({utm_source:"x",utm_campaign:"campaign"})`,
  "@/lib/supabase-server":`export const createClient=async()=>({auth:{getUser:async()=>({data:{user:globalThis.__giftFixture.user}})}})`,
  "@/lib/supabase-admin":`const f=globalThis.__giftFixture;export const createAdminClient=()=>({
    from(t){return {select(){return this},eq(){return this},order(){return {data:[],error:null}},async maybeSingle(){return {data:t==="cursos"?f.course:t==="gift_checkout_intents"?f.intent:t==="compras"?f.knownPurchase:t==="gift_erased_sessions"?f.erasedSession:f.gift,error:null}},async insert(x){f.calls.push({name:"insert:"+t,args:x});f.intent=x;return {error:null}},async upsert(){f.calls.push({name:"upsert:"+t});return {error:null}}}},
    rpc(name,args){f.calls.push({name,args});return Promise.resolve({data:f.rpcResult,error:null})}
  })`,
  "@/lib/gift-recipient-outbox":"export const giftHubReady=()=>false;export const dispatchGiftEnrollment=async()=>false;",
  "@/lib/hub-client-event":"export const reportClientToHub=async()=>null",
  "@/lib/access-email":"export const sendAccessEmail=async()=>{globalThis.__giftFixture.calls.push({name:'legacy-email'})}",
  "@/lib/find-auth-user":"export const findAuthUserByEmail=async()=>({id:'buyer',app_metadata:{}})",
  "@/lib/entidad-origen":"export const buscarEntidad=()=>null",
  "@/lib/course-purchase-outbox":"export const dispatchCoursePurchase=async()=>{globalThis.__giftFixture.calls.push({name:'ordinary-welcome'});return true}",
};
registerHooks({resolve(specifier,ctx,next){
  if(specifier in stubs)return {url:"data:text/javascript,"+encodeURIComponent(stubs[specifier]),shortCircuit:true};
  if(aliases.some(a=>specifier==="@/lib/"+a||specifier==="./"+a))return {url:pathToFileURL(resolve(root,"lib",specifier.split("/").at(-1)+".ts")).href,shortCircuit:true};
  return next(specifier,ctx);
}});
const checkout=(await import("../src/app/api/checkout/scouting-gift/route.ts")).POST;
const webhook=(await import("../src/app/api/webhook/route.ts")).POST;
const issue=(await import("../src/app/api/regalos/emitir/route.ts")).POST;
const claim=(await import("../src/app/api/regalos/canjear/route.ts")).POST;
const {giftIntentDigest,giftEmailKey}=await import("../src/lib/course-gifts.ts");
const {giftTokenDigest,recipientEmailDigest}=await import("../src/lib/course-gift-token.ts");
const origin="https://www.jorgelorenzo.coach";
const req=(path,body={},o=origin)=>{
 const json=JSON.stringify(path==="/api/webhook"?f.payment:body);
 const sig=path==="/api/webhook"?signatureSdk.webhooks.generateTestHeaderString({payload:json,secret:f.validSignature?fixtureSecret:"whsec_bad_fixture"}):"";
 return {url:origin+path,nextUrl:new URL(origin+path),headers:{get:k=>k==="origin"?o:k==="stripe-signature"?sig:""},text:async()=>json};
};
const start="/api/checkout/scouting-gift?price=12000";
const reset=()=>{f.calls=[];f.user=null;f.internal=false;f.verify=true;f.validSignature=true;f.access={allowed:true,priority:false};f.offer={estado:"disponible",precio:12000,url:"https://buy.stripe.com/fixture"};f.intent=null;f.gift=null;f.rpcResult=null;f.knownPurchase=null;f.erasedSession=null;f.canonicalSession=null;delete process.env.GROWTH_HUB_INGEST_URL;delete process.env.COURSE_TEST_FULFILLMENT;};
const buyer={id:"buyer",email:"buyer@example.invalid",email_confirmed_at:"2027-01-01"};
const recipient={id:"recipient",email:"receiver@example.invalid",email_confirmed_at:"2027-01-01"};
const uuid="c2bc254c-c87d-4c28-a6ca-a1afb3457b40";
let ref,token;
test("Separate checkout: origin, flag, Jan1, price, opening, priority, admin-preview and existing seat link",async()=>{
 reset();
 process.env.SCOUTING_GIFT_EMAIL_HMAC_V1=randomBytes(32).toString("base64url");
 process.env.SCOUTING_GIFT_HUB_READY="1";process.env.HUB_CONTACT_EVENTS_URL="https://hub.invalid";process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET="fixture-only";
 delete process.env.SCOUTING_GIFT_ENABLED;
 assert.equal((await checkout(req(start))).status,303);
 assert.equal(f.calls.length,0);
 process.env.SCOUTING_GIFT_ENABLED="1";
 const original=Date.now;
 Date.now=()=>Date.parse("2026-12-31T23:59:59+01:00");
 assert.equal((await checkout(req(start))).status,303);assert.equal(f.calls.length,0);
 Date.now=()=>Date.parse("2027-01-01T10:00:00+01:00");
 try{
   assert.equal((await checkout(req(start,{},"https://wrong.invalid"))).status,403);
   assert.equal((await checkout(req("/api/checkout/scouting-gift?price=9999"))).status,303);
   f.internal=true;await checkout(req(start));f.internal=false;
   f.access.priority=true;await checkout(req(start));f.access.priority=false;
   f.offer.precio=9999;await checkout(req(start));f.offer.precio=12000;
   assert.equal(f.calls.length,0);
   const result=await checkout(req(start));assert.equal(result.status,303);
   const u=new URL(result.url);assert.equal(u.origin,"https://buy.stripe.com");
   ref=u.searchParams.get("client_reference_id");assert(ref?.startsWith("giftv1_"));
   assert.equal(f.intent.token_hash,giftIntentDigest(ref));assert(!JSON.stringify(f.intent).includes(ref));
   assert.equal(f.intent.attribution.utm_content,"01-01-regalo-reyes");
 }finally{Date.now=original}
});
function event(patch={}){
 f.payment={type:"checkout.session.completed",data:{object:{id:"cs_live_fixture",status:"complete",mode:"payment",payment_status:"paid",livemode:true,payment_link:"plink_regular",customer_details:{email:"buyer@example.invalid"},client_reference_id:ref,amount_total:12000,currency:"eur",...patch}}};
}
test("Signed, paid verified gift webhook uses dedicated RPC only; normal purchase still uses ordinary RPC",async()=>{
 reset();f.intent={attribution:{utm_content:"01-01-regalo-reyes"}};f.rpcResult=uuid;f.gift={state:"pending"};
 event();f.validSignature=false;assert.equal((await webhook(req("/api/webhook"))).status,401);assert.equal(f.calls.length,0);
 f.validSignature=true;event({payment_status:"unpaid"});assert.equal((await webhook(req("/api/webhook"))).body.pending,true);
 event({livemode:false});assert.equal((await webhook(req("/api/webhook"))).body.testSkipped,true);
 event({amount_total:9999});assert.equal((await webhook(req("/api/webhook"))).status,409);
 event({client_reference_id:"giftv1_invalid"});assert.equal((await webhook(req("/api/webhook"))).status,409);
 event();f.verify=false;assert.equal((await webhook(req("/api/webhook"))).status,409);assert.equal(f.calls.length,0);
 f.verify=true;f.intent=null;assert.equal((await webhook(req("/api/webhook"))).status,503);
 f.calls=[];f.intent={attribution:{}};assert.equal((await webhook(req("/api/webhook"))).status,200);
 assert.equal(f.calls.filter(x=>x.name==="register_paid_gift").length,1);assert(!f.calls.some(x=>x.name==="register_paid_course"||x.name==="ordinary-welcome"));
 assert.equal(f.calls.find(x=>x.name==="register_paid_gift").args.p_intent_hash,giftIntentDigest(ref));
 f.calls=[];await webhook(req("/api/webhook"));assert.equal(f.calls.find(x=>x.name==="register_paid_gift").args.p_session_id,"cs_live_fixture");
 f.calls=[];event({client_reference_id:"jl1_example"});assert.equal((await webhook(req("/api/webhook"))).status,200);
 assert(f.calls.some(x=>x.name==="register_paid_course"));assert(f.calls.some(x=>x.name==="ordinary-welcome"));
});
test("Authenticated issuance stores only digest/HMAC and returns fragment; redemption identity is server-derived",async()=>{
 reset();const data={giftId:uuid,name:"Coach",dedication:"Feliz año",email:"receiver@example.invalid"};
 assert.equal((await issue(req("/api/regalos/emitir",data))).status,401);
 f.user=buyer;assert.equal((await issue(req("/api/regalos/emitir",data,"https://bad.invalid"))).status,403);
 f.rpcResult=uuid;
 const result=await issue(req("/api/regalos/emitir",data));assert.equal(result.status,200);
 const link=new URL(result.body.url);assert.equal(link.pathname,"/regalo");assert.equal(link.search,"");
 token=link.hash.slice(3);assert.equal(token.length,43);
 const call=f.calls.at(-1);assert.equal(call.args.p_token_hash,giftTokenDigest(token));assert.equal(call.args.p_buyer_id,buyer.id);assert.equal(call.args.p_email_hash,recipientEmailDigest(uuid,recipient.email,giftEmailKey()));assert(!JSON.stringify(call).includes(data.email));
 f.calls=[];f.user=null;assert.equal((await claim(req("/api/regalos/canjear",{token}))).status,401);
 f.user={...recipient,email_confirmed_at:null};assert.equal((await claim(req("/api/regalos/canjear",{token}))).status,401);
 f.user=recipient;assert.equal((await claim(req("/api/regalos/canjear",{token:"bad"}))).status,409);
 f.gift={id:uuid,email_key_version:1};f.rpcResult={course_id:6,recipient_name:"Coach",dedication:"Feliz año"};
 const redeemed=await claim(req("/api/regalos/canjear",{token,recipientId:"spoof",email:"spoof@example.invalid"}));
 assert.equal(redeemed.status,200);assert.equal(redeemed.body.courseUrl,"/ver/scouting-del-analisis-al-plan-de-partido");
 assert.equal(f.calls.at(-1).args.p_recipient_id,recipient.id);assert.equal(f.calls.at(-1).args.p_email_hash,recipientEmailDigest(uuid,recipient.email,giftEmailKey()));
 f.rpcResult=null;assert.equal((await claim(req("/api/regalos/canjear",{token}))).status,409);
});

test("Full signed gift refund uses only idempotent revocation RPC; partial/ordinary refunds do not revoke",async()=>{
 reset();f.rpcResult=true;f.intent={token_hash:"fixture"};
 const refunded={id:"cs_live_fixture",client_reference_id:ref,payment_link:"plink_regular",amount_total:12000,currency:"eur"};
 f.refundSessions=[refunded];
 f.payment={type:"charge.refunded",data:{object:{livemode:true,refunded:false,amount:12000,amount_refunded:100,payment_intent:"pi_fixture"}}};
 assert.equal((await webhook(req("/api/webhook"))).status,200);assert.equal(f.calls.length,0);
 f.payment.data.object.refunded=true;f.payment.data.object.amount_refunded=12000;
 assert.equal((await webhook(req("/api/webhook"))).status,200);
 assert.equal(f.calls.at(-1).name,"revoke_course_gift");assert.equal(f.calls.at(-1).args.p_session_id,"cs_live_fixture");
 f.calls=[];f.refundSessions=[{...refunded,client_reference_id:"jl1_normal"}];
 assert.equal((await webhook(req("/api/webhook"))).status,200);assert.equal(f.calls.length,0);
});

test("Actual SDK signature verification: lost final dispute revokes the gift; won dispute/ordinary purchase do not",async()=>{
 reset();f.rpcResult=true;f.intent={token_hash:"fixture"};
 const refunded={id:"cs_live_fixture",client_reference_id:ref,payment_link:"plink_regular",amount_total:12000,currency:"eur"};
 f.refundSessions=[refunded];
 f.payment={type:"charge.dispute.closed",data:{object:{livemode:true,status:"won",payment_intent:"pi_fixture"}}};
 assert.equal((await webhook(req("/api/webhook"))).status,200);assert.equal(f.calls.length,0);
 f.payment.data.object.status="lost";
 assert.equal((await webhook(req("/api/webhook"))).status,200);
 assert.equal(f.calls.at(-1).name,"revoke_course_gift");assert.equal(f.calls.at(-1).args.p_session_id,"cs_live_fixture");
 f.calls=[];f.refundSessions=[{...refunded,client_reference_id:"jl1_normal"}];
 assert.equal((await webhook(req("/api/webhook"))).status,200);assert.equal(f.calls.length,0);
});

test("Existing gift payment and erased session replay ACK without auth creation, new purchase or ordinary welcome",async()=>{
 reset();f.rpcResult=true;f.intent={attribution:{}};f.gift={state:"redeemed",intent_hash:giftIntentDigest(ref)};
 f.knownPurchase={id:123,curso_id:6};event();
 assert.equal((await webhook(req("/api/webhook"))).body.replayed,true);assert.equal(f.calls.length,0);
 f.knownPurchase=null;f.erasedSession={session_id:"cs_live_fixture"};
 assert.equal((await webhook(req("/api/webhook"))).body.erased,true);assert.equal(f.calls.length,0);
});

test("Legacy API event only: canonical Stripe lookup verifies gift link and missing fields, mismatch fails closed",async()=>{
 reset();f.rpcResult=uuid;f.intent={attribution:{}};f.gift={state:"pending"};
 event();f.canonicalSession={...f.payment.data.object};
 f.payment.data.object={id:f.canonicalSession.id,livemode:true,payment_status:"paid",client_reference_id:ref};
 assert.equal((await webhook(req("/api/webhook"))).status,200);
 assert(f.calls.some(x=>x.name==="register_paid_gift"));assert(!f.calls.some(x=>x.name==="register_paid_course"));
 f.calls=[];f.canonicalSession={...f.canonicalSession,client_reference_id:"jl1_mismatch"};
 assert.equal((await webhook(req("/api/webhook"))).status,409);assert.equal(f.calls.length,0);
});
