import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const fixture={row:null,hub:"queued",hubCalls:0,emailCalls:0,failEmail:false};
globalThis.__courseOutboxFixture=fixture;
const stubs={
 "@/lib/hub-client-event":"export const reportCourseToHub=async()=>{const f=globalThis.__courseOutboxFixture;f.hubCalls++;return f.hub}",
 "@/lib/scouting-payment-links":"export const SCOUTING_SLUG='scouting-del-analisis-al-plan-de-partido';",
 "@/lib/email-shell":"export const correoCoach=x=>x.bodyHtml,parrafo=x=>x,boton=(x,y)=>x+y,esc=x=>x;",
 "@/lib/send-email":"export const sendEmail=async x=>{const f=globalThis.__courseOutboxFixture;f.emailCalls++;f.lastEmail=x;if(f.failEmail)throw Error('fixture')};",
};
registerHooks({resolve(specifier,context,nextResolve) {
  if (!(specifier in stubs)) return nextResolve(specifier,context);
  return {url:"data:text/javascript,"+encodeURIComponent(stubs[specifier]),shortCircuit:true};
}});
const {dispatchCoursePurchase}=await import("../src/lib/course-purchase-outbox.ts");
const admin={from:()=>({
  vals:null,conds:[],update(v){this.vals=v;return this},eq(k,v){this.conds.push(row=>row[k]===v);return this},
  is(k,v){this.conds.push(row=>row[k]==v);return this},
  or(){this.conds.push(row=>!row.lease_until||Date.parse(row.lease_until)<Date.now());return this},select(){return this},
  async maybeSingle(){const row=fixture.row;if(!row||!this.conds.every(fn=>fn(row)))return {data:null};
    if(this.vals)Object.assign(row,this.vals);
    return {data:{...row},error:null};},
})};
function init(slug="laboratorio-2526",needs=true){
 fixture.row={session_id:"cs_live_fixture",completed_at:null,lease_token:null,lease_until:null,hub_status:null,needs_access_email:needs,
 payload:{email:"none@example.invalid",firstName:"Test",stripeSessionId:"cs_live_fixture",productSlug:slug,confirmedCourse:{title:"Test",livemode:true}}};
 fixture.hub="queued";fixture.hubCalls=0;fixture.emailCalls=0;fixture.failEmail=false;
}
const dispatch=()=>dispatchCoursePurchase(admin,"cs_live_fixture");
test("Reintento tras Hub caído, ACK durable y deduplicación del procesado",async()=>{
 init();
 fixture.hub="failed";
 assert.equal(await dispatch(),false);
 assert.equal(fixture.row.completed_at,null);
 assert.equal(fixture.row.last_error,"hub");
 fixture.hub="queued";
 assert.equal(await dispatch(),true);
 assert.ok(fixture.row.completed_at);
 assert.deepEqual(fixture.row.payload,{stripeSessionId:"cs_live_fixture",productSlug:"laboratorio-2526"});
 assert.equal(fixture.emailCalls,0);
 assert.equal(await dispatch(),true);
 assert.equal(fixture.hubCalls,2);
});
test("Lab sin plantilla: correo técnico solo cuenta nueva, no se reemite evento al reintentar",async()=>{
 init();
 fixture.hub="disabled";fixture.failEmail=true;
 assert.equal(await dispatch(),false);
 assert.equal(fixture.row.hub_status,"disabled");
 assert.ok(fixture.row.fallback_started_at);
 fixture.failEmail=false;
 assert.equal(await dispatch(),true);
 assert.equal(fixture.hubCalls,1);
 assert.equal(fixture.emailCalls,2);
 assert.equal(fixture.lastEmail.idempotencyKey,"acceso-cs_live_fixture");
 assert.ok(fixture.lastEmail.html.includes("/login"));
 init("laboratorio-2526",false);
 fixture.hub="disabled";
 assert.equal(await dispatch(),true);
 assert.equal(fixture.emailCalls,0);
});
test("Scouting sin plantilla no envía alternativa: revisión manual",async()=>{
 init("scouting-del-analisis-al-plan-de-partido");
 fixture.hub="disabled";
 assert.equal(await dispatch(),true);
 assert.equal(fixture.row.last_error,"scouting_welcome_disabled_manual_review");
 assert.equal(fixture.emailCalls,0);
 assert.equal(fixture.row.completed_at,null);
});
test("Un lease vigente impide ejecutar dos veces el envío",async()=>{
 init();
 fixture.row.lease_until=new Date(Date.now()+60_000).toISOString();
 assert.equal(await dispatch(),false);
 assert.equal(fixture.hubCalls,0);
});
