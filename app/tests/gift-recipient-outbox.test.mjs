import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const stubs={"@/lib/scouting-payment-links":"export const SCOUTING_ID=6,SCOUTING_SLUG='scouting-del-analisis-al-plan-de-partido';"};
registerHooks({resolve(s,c,n){return s in stubs?{url:"data:text/javascript,"+encodeURIComponent(stubs[s]),shortCircuit:true}:n(s,c)}});
const {dispatchGiftEnrollment}=await import("../src/lib/gift-recipient-outbox.ts");
const id="gift-fixture",uid="11111111-2222-3333-4444-555555555555";
function fixture({live=true,revoked=false,fail=false,loseLease=false}={}){
 let state={gift_id:id,completed_at:null,lease_token:null,lease_until:null},events=[],writes=[];
 const gift={id,state:revoked?"revoked":"redeemed",redeemed_by:uid,compra_id:99};
 const purchase={user_id:uid,curso_id:6,stripe_session_id:live?"cs_live_fixture":"cs_test_fixture"};
 const user={id:uid,email:"recipient@example.invalid",email_confirmed_at:"2027-01-01"};
 const admin={
  from(table){let patch=null,filters={};const q={
   update(v){patch=v;return q},
   eq(k,v){filters[k]=v;return q},
   is(k,v){filters[k]=v;return q},
   or(){return q},
   select(){return q},
   async maybeSingle(){
    if(table==="course_gifts")return {data:gift,error:null};
    if(table==="compras")return {data:purchase,error:null};
    if(table!=="gift_recipient_events")throw Error("unexpected table");
    if(loseLease&&filters.lease_token&&patch===null)state={...state,completed_at:"revoked",lease_token:null};
    if(Object.entries(filters).some(([k,v])=>state[k]!==v))return {data:null,error:null};
    if(patch){state={...state,...patch};writes.push(patch);}
    return {data:state,error:null};
   }
  };return q;},
  auth:{admin:{async getUserById(requested){assert.equal(requested,uid);return {data:{user},error:null};}}}
 };
 const fetch=async(url,options)=>{
   assert.equal(url,"https://hub.example.invalid/events");
   const event=JSON.parse(options.body);events.push(event);
   return {ok:!fail,json:async()=>({event_id:event.event_id,gift_enrollment_status:fail?"ignored":"recorded"})};
 };
 return {admin,fetch,events,writes,state:()=>state};
}
process.env.SCOUTING_GIFT_HUB_READY="1";process.env.HUB_CONTACT_EVENTS_URL="https://hub.example.invalid/events";process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET="synthetic";
test("Recipient outbox sends no price, buyer, gift art/email hash/token, or marketing consent; explicit ACK and no duplicate",async()=>{
 const f=fixture(),old=globalThis.fetch;globalThis.fetch=f.fetch;
 try{
  assert(await dispatchGiftEnrollment(f.admin,id));assert.equal(f.events.length,1);
  const event=f.events[0];assert.equal(event.event_id,"gift:cs_live_fixture:recipient");assert.equal(event.email,"recipient@example.invalid");
  assert.equal(event.source,"scouting_regalo_canjeado");assert.equal(event.payload.recipient_user_id,uid);
  for(const field of ["amount_minor","purchase_kind","dedication","token_hash","email_hash"])assert(!(field in event.payload));
  assert(!("email_marketing_consent" in event));assert(f.state().completed_at);
  assert(await dispatchGiftEnrollment(f.admin,id));assert.equal(f.events.length,1);
 }finally{globalThis.fetch=old}
});
test("Sandbox/revoked/lease lost never send; ambiguous Hub failure requeues",async()=>{
 const old=globalThis.fetch;
 try{
  for(const opts of [{live:false},{revoked:true},{loseLease:true}]){
   const f=fixture(opts);globalThis.fetch=f.fetch;await dispatchGiftEnrollment(f.admin,id);assert.equal(f.events.length,0);
  }
  const f=fixture({fail:true});globalThis.fetch=f.fetch;assert.equal(await dispatchGiftEnrollment(f.admin,id),false);
  assert.equal(f.state().completed_at,null);assert.equal(f.state().lease_token,null);assert.equal(f.state().last_error,"gift_enrollment_pending");assert(f.state().next_attempt_at);
 }finally{globalThis.fetch=old}
});
