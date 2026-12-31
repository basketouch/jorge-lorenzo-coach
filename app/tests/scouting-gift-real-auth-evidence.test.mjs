/** Real local Auth + PostgREST + native PostgreSQL, actual JLC API handlers and verified
 * Stripe sandbox evidence. Stripe transport/signature are replayed locally, not delivery
 * by Stripe. Run only inside isolated local auth runner; real URLs are forbidden. */
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {readFile} from "node:fs/promises";
import {randomBytes} from "node:crypto";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {createClient} from "@supabase/supabase-js";
import StripeSDK from "stripe";
const local=process.env.GIFT_AUTH_TEST_URL;
assert(local&&/^http:\/\/(127\.0\.0\.1|localhost):[0-9]+\/?$/.test(local),"require an isolated loopback Auth/REST gateway");
const anon=process.env.GIFT_AUTH_TEST_ANON_KEY, service=process.env.GIFT_AUTH_TEST_SERVICE_KEY;
assert(anon&&service&&anon!==service,"synthetic JWT keys from isolated runner required");
const evidence=JSON.parse(await readFile(process.env.STRIPE_TEST_EVIDENCE_FILE,"utf8"));
assert(evidence.mode==="after"&&evidence.gift.session.livemode===false&&evidence.paymentEvent.livemode===false);
const early=evidence.links.find(x=>x.tier==="early"),regular=evidence.links.find(x=>x.tier==="regular"),paid=evidence.gift.session;
assert(early&&regular&&early.livemode===false&&regular.livemode===false);
assert(paid.customer_details.email==="gift-buyer@example.invalid"&&paid.amount_total===12000&&regular.paidCount===1);
const baseFetch=globalThis.fetch;
globalThis.fetch=async (input,init)=>{
 const url=new URL(typeof input==="string"?input:(input instanceof URL?input.href:input.url));
 if(url.hostname!=="127.0.0.1"&&url.hostname!=="localhost")throw Error("Non-loopback call prohibited in Auth test");
 return baseFetch(input,init);
};
Object.assign(process.env,{
 NEXT_PUBLIC_SUPABASE_URL:local,NEXT_PUBLIC_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,
 STRIPE_SECRET_KEY:"sk_test_fixture_only",STRIPE_WEBHOOK_SECRET:"whsec_fixture_only",
 SCOUTING_EARLY_LINK_ID:early.id,SCOUTING_EARLY_PRICE_ID:early.price.id,
 SCOUTING_REGULAR_LINK_ID:regular.id,SCOUTING_REGULAR_PRICE_ID:regular.price.id,
 SCOUTING_GIFT_EMAIL_HMAC_V1:randomBytes(32).toString("base64url"),
 SCOUTING_GIFT_TEST_ORIGIN:"http://localhost:3000",COURSE_TEST_FULFILLMENT:"1",VERCEL_ENV:"test",
});
for(const k of ["GROWTH_HUB_INGEST_URL","GROWTH_HUB_INGEST_TOKEN","SCOUTING_GIFT_HUB_READY","HUB_CONTACT_EVENTS_URL","JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET"])delete process.env[k];
const sdk=new StripeSDK("sk_test_fixture_only");
globalThis.__giftLocalStripe={verify:(b,s,k)=>sdk.webhooks.constructEvent(b,s,k),lineItems:evidence.gift.lineItems,session:paid};
globalThis.__giftAuthClient=null;
const admin=createClient(local,service,{auth:{persistSession:false,autoRefreshToken:false}});
const root=resolve(import.meta.dirname,"../src");
const aliases=["course-gifts","course-gift-token","scouting-source","scouting-payment-links","supabase-admin","find-auth-user","gift-recipient-outbox"];
const stubs={
 stripe:`const f=globalThis.__giftLocalStripe;export default class Stripe{webhooks={constructEvent:(b,s,k)=>f.verify(b,s,k)};checkout={sessions:{retrieve:async()=>f.session,listLineItems:async()=>({data:f.lineItems,has_more:false}),list:async()=>({data:[f.session],has_more:false})}}};`,
 "next/server":`export const NextResponse={json:(body,options={})=>new Response(JSON.stringify(body),{status:options.status??200,headers:{"Content-Type":"application/json",...options.headers}})};export const NextRequest=class{};`,
 "@/lib/supabase-server":"export const createClient=async()=>globalThis.__giftAuthClient;",
 "./scouting-december":"export const decemberStock=()=>({}),decemberCheckout=()=>null,confirmDecember=()=>false,deadline=0;",
 "./course-capacity":"export const allocation=()=>({}),expandLink=()=>null,seatCounts=()=>({});",
 "./scouting-private":"export const inventory=()=>[],privateCheckout=()=>null,confirmPrivateSeat=()=>false;",
 "@/lib/hub-client-event":"export const reportClientToHub=async()=>{throw Error('No external CRM');};",
 "@/lib/access-email":"export const sendAccessEmail=async()=>{throw Error('No external email');};",
 "@/lib/entidad-origen":"export const buscarEntidad=()=>null;",
 "@/lib/course-purchase-outbox":"export const dispatchCoursePurchase=async()=>{throw Error('No normal welcome for gift');};"
};
registerHooks({resolve(s,c,n){
 if(s in stubs)return {url:"data:text/javascript,"+encodeURIComponent(stubs[s]),shortCircuit:true};
 if(aliases.some(a=>s==="@/lib/"+a||s==="./"+a))return {url:pathToFileURL(resolve(root,"lib",s.split("/").at(-1)+".ts")).href,shortCircuit:true};
 return n(s,c);
}});
const {POST:webhook}=await import("../src/app/api/webhook/route.ts");
const {POST:issue}=await import("../src/app/api/regalos/emitir/route.ts");
const {POST:claim}=await import("../src/app/api/regalos/canjear/route.ts");
const {GET:list}=await import("../src/app/api/regalos/route.ts");
const {giftIntentDigest}=await import("../src/lib/course-gifts.ts");
function req(path,body,event=false){
 const text=JSON.stringify(body),origin="http://localhost:3000";
 const sig=event?sdk.webhooks.generateTestHeaderString({payload:text,secret:process.env.STRIPE_WEBHOOK_SECRET}):"";
 return {url:origin+path,nextUrl:new URL(origin+path),headers:{get:k=>k==="origin"?origin:k==="stripe-signature"?sig:""},text:async()=>text};
}
async function ok(r){const j=await r.json();if(!r.ok)throw Error("Local handler failed: "+r.status+" "+JSON.stringify(j));return j;}
function checked(r){if(r.error)throw Error("Local Auth/REST error: "+r.error.message);return r.data;}
async function signIn(email,password){
 const client=createClient(local,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 checked(await client.auth.signInWithPassword({email,password}));
 const {user}=checked(await client.auth.getUser());assert(user?.email===email&&user.email_confirmed_at);
 return {client,user};
}
const before=checked(await admin.from("compras").select("id").eq("stripe_session_id",paid.id));
assert.equal(before.length,0,"fresh local test DB required");
assert.equal(giftIntentDigest(paid.client_reference_id),evidence.gift.intentHash);
checked(await admin.from("gift_checkout_intents").insert({token_hash:evidence.gift.intentHash,attribution:{utm_content:"01-01-regalo-reyes"}}));
await ok(await webhook(req("/api/webhook",evidence.paymentEvent,true)));
await ok(await webhook(req("/api/webhook",evidence.paymentEvent,true)));
const purchases=checked(await admin.from("compras").select("id,user_id,curso_id,stripe_session_id").eq("stripe_session_id",paid.id));
assert.equal(purchases.length,1);const purchase=purchases[0];assert.equal(purchase.user_id,null);assert.equal(purchase.curso_id,6);
const gift=checked(await admin.from("course_gifts").select("id,state,buyer_user_id").eq("compra_id",purchase.id).single());
assert.equal(gift.state,"pending");
const buyerUser=checked(await admin.auth.admin.getUserById(gift.buyer_user_id)).user;
assert.equal(buyerUser.email,"gift-buyer@example.invalid");
const pw="Fixture-"+randomBytes(12).toString("hex")+"A1!";
checked(await admin.auth.admin.updateUserById(buyerUser.id,{password:pw,email_confirm:true}));
const buyer=await signIn(buyerUser.email,pw);
assert.equal(checked(await buyer.client.rpc("tiene_acceso",{p_curso_id:6})),false);
globalThis.__giftAuthClient=buyer.client;assert.equal((await ok(await list())).gifts.length,1);
const recipientEmail="gift-recipient@example.invalid";
checked(await admin.auth.admin.createUser({email:recipientEmail,password:pw,email_confirm:true}));
const recipient=await signIn(recipientEmail,pw);
const emitted=await ok(await issue(req("/api/regalos/emitir",{giftId:gift.id,name:"Coach Test",dedication:"Regalo de Reyes",email:recipientEmail})));
const u=new URL(emitted.url);assert.equal(u.origin,"http://localhost:3000");assert.equal(u.pathname,"/regalo");assert.equal(u.search,"");
const token=u.hash.slice(3);
assert.equal((await claim(req("/api/regalos/canjear",{token}))).status,409,"payer must not redeem recipient's gift");
globalThis.__giftAuthClient=recipient.client;
const response=await ok(await claim(req("/api/regalos/canjear",{token})));
assert.equal(response.name,"Coach Test");assert.equal(response.courseUrl,"/ver/scouting-del-analisis-al-plan-de-partido");
assert.deepEqual(await ok(await claim(req("/api/regalos/canjear",{token}))),response);
assert.equal(checked(await recipient.client.rpc("tiene_acceso",{p_curso_id:6})),true);
assert.equal(checked(await buyer.client.rpc("tiene_acceso",{p_curso_id:6})),false);
const settled=checked(await admin.from("compras").select("id,user_id").eq("stripe_session_id",paid.id));
assert.equal(settled.length,1);assert.equal(settled[0].id,purchase.id);assert.equal(settled[0].user_id,recipient.user.id);
assert.equal(checked(await admin.from("gift_recipient_events").select("gift_id").eq("gift_id",gift.id)).length,1);
console.log("PASS actual local GoTrue buyer/recipient login & getUser, live PostgREST RPC, synthetic stripe-signed real sandbox purchase fixture → one reserved row → one authenticated claim, wrong account rejected, duplicate webhook/claim idempotent, recipient only entitlement");
const fakeRefund={id:"evt_fixture_refund",type:"charge.refunded",livemode:false,data:{object:{livemode:false,refunded:true,amount:12000,amount_refunded:12000,payment_intent:paid.payment_intent}}};
if(process.env.GIFT_AUTH_TEST_ERASURE==="1"){
 checked(await admin.auth.admin.deleteUser(recipient.user.id));
 assert.equal(checked(await admin.from("compras").select("id").eq("stripe_session_id",paid.id)).length,0);
 assert.equal(checked(await admin.from("gift_erased_sessions").select("session_id").eq("session_id",paid.id)).length,1);
 const replay=await ok(await webhook(req("/api/webhook",evidence.paymentEvent,true)));assert.equal(replay.erased,true);
 assert.equal(checked(await admin.from("compras").select("id").eq("stripe_session_id",paid.id)).length,0);
 await ok(await webhook(req("/api/webhook",fakeRefund,true)));
 assert.equal(checked(await admin.from("course_gifts").select("id").eq("id",gift.id)).length,0);
 assert.equal(checked(await buyer.client.rpc("tiene_acceso",{p_curso_id:6})),false);
 console.log("PASS actual local GoTrue recipient deletion: session tombstone, paid webhook replay and refund cannot recreate purchase/gift or grant buyer");
}else{
await ok(await webhook(req("/api/webhook",fakeRefund,true)));
assert.equal(checked(await recipient.client.rpc("tiene_acceso",{p_curso_id:6})),false);
assert.equal((await claim(req("/api/regalos/canjear",{token}))).status,409);
assert.equal(checked(await admin.from("course_gifts").select("state").eq("id",gift.id).single()).state,"revoked");
assert(checked(await admin.from("gift_recipient_events").select("completed_at").eq("gift_id",gift.id).single()).completed_at);
console.log("PASS synthetic full-refund replay revokes only gift entitlement and pending recipient event; no external calls or messages");

}
