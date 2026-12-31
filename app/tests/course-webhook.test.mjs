import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";

// Prueba de integración de la ruta real con todos los sistemas externos simulados.
const fixture={calls:[],price:"price_lab",outbox:true,dispatch:true,existing:true,event:null};
globalThis.__courseWebhookFixture=fixture;
const stubs={
  "@/lib/course-gifts":"export const giftReference=()=>false;export const giftIntentDigest=()=>null;",
  "@/lib/scouting-source":"export const scoutingAttribution=()=>({});",
  "next/server":"export const NextResponse={json:(body,options={})=>({body,status:options.status??200})}; export const NextRequest=class {}",
  "stripe":"const f=globalThis.__courseWebhookFixture; export default class Stripe {webhooks={constructEvent:()=>f.event}; checkout={sessions:{retrieve:async()=>f.event.data.object,listLineItems:async()=>({data:[{quantity:1,price:{id:f.price}}],has_more:false})}}}",
  "@/lib/supabase-admin":`const f=globalThis.__courseWebhookFixture;
    export const createAdminClient=()=>({
      auth:{admin:{createUser:async()=>{f.calls.push("create");return {data:{user:{id:"user1"}},error:null}}}},
      from:(table)=>({select(){return this},eq(){return this},async maybeSingle(){return {data:{id:1,titulo:"Laboratorio",stripe_price_id:"price_lab"},error:null}},async upsert(){f.calls.push("upsert:"+table);return {error:null}}}),
      async rpc(name,args){f.calls.push({name,args});return {data:f.outbox,error:null}},
    })`,
  "@/lib/hub-client-event":"export const reportClientToHub=async()=> 'saved';",
  "@/lib/access-email":"export const sendAccessEmail=async()=>{globalThis.__courseWebhookFixture.calls.push('legacy-email')}",
  "@/lib/find-auth-user":"export const findAuthUserByEmail=async()=>globalThis.__courseWebhookFixture.existing?{id:'user1',app_metadata:{}}:null",
  "@/lib/entidad-origen":"export const buscarEntidad=()=>null",
  "@/lib/scouting-payment-links":"export const SCOUTING_ID=6,SCOUTING_SLUG='scouting-del-analisis-al-plan-de-partido'; export const isScoutingPrice=()=>false;export const scoutingSession=()=>false;export const verifyScoutingPayment=async()=>false;",
  "@/lib/course-purchase-outbox":"export const dispatchCoursePurchase=async()=>{const f=globalThis.__courseWebhookFixture;f.calls.push('dispatch');return f.dispatch}",
};
registerHooks({resolve(specifier,context,nextResolve) {
  if (!(specifier in stubs)) return nextResolve(specifier,context);
  return {url:"data:text/javascript,"+encodeURIComponent(stubs[specifier]),shortCircuit:true};
}});
const {POST}=await import("../src/app/api/webhook/route.ts");
delete process.env.GROWTH_HUB_INGEST_URL;
delete process.env.COURSE_TEST_FULFILLMENT;
const request={text:async()=>"",headers:{get:()=>""}};
function event(patch={},type="checkout.session.completed"){
  fixture.calls=[];
  fixture.event={type,data:{object:{id:"cs_live_fixture",status:"complete",mode:"payment",payment_status:"paid",livemode:true,
    metadata:{slug:"laboratorio-2526",utm_campaign:"fixture"},customer_details:{email:"none@example.invalid",name:"Test Name"},amount_total:11999,currency:"eur",...patch}}};
}
test("No entrega acceso ni comunica cobros pendientes, test o precio desajustado",async()=>{
  event({payment_status:"unpaid"});
  assert.equal((await POST(request)).body.pending,true);
  assert.deepEqual(fixture.calls,[]);
  event({livemode:false});
  assert.equal((await POST(request)).body.testSkipped,true);
  assert.deepEqual(fixture.calls,[]);
  event();
  fixture.price="price_incorrect";
  assert.equal((await POST(request)).status,409);
  assert.deepEqual(fixture.calls,[]);
  fixture.price="price_lab";
});
test("Compra Lab descontada: perfil, registro transaccional, y solo luego evento, incluso pago asíncrono",async()=>{
  fixture.existing=false;
  event({},"checkout.session.async_payment_succeeded");
  assert.equal((await POST(request)).status,200);
  assert.equal(fixture.calls[0],"create");
  assert.equal(fixture.calls[1],"upsert:usuarios");
  const rpc=fixture.calls[2];
  assert.equal(rpc.name,"register_paid_course");
  assert.equal(rpc.args.p_session_id,"cs_live_fixture");
  assert.equal(rpc.args.p_new_account,true);
  assert.equal(rpc.args.p_event.amountMinor,11999);
  assert.equal(rpc.args.p_event.attribution.utm_campaign,"fixture");
  assert.equal(fixture.calls[3],"dispatch");
  fixture.existing=true;
  fixture.dispatch=false;
  event();
  assert.equal((await POST(request)).status,503);
  assert.equal(fixture.calls[1].args.p_new_account,false);
  assert.equal(fixture.calls[2],"dispatch");
  fixture.dispatch=true;
  fixture.outbox=false;
  event();
  assert.equal((await POST(request)).status,200);
  assert.equal(fixture.calls.some(x=>x==="dispatch"||x==="legacy-email"),false);
});
