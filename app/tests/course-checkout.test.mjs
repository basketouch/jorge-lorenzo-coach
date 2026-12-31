import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";

// Este test ejecuta la ruta real de checkout con Stripe, Supabase y Next simulados.
// No llama a redes ni crea sesiones reales.
const fixtures = {
  course:{id:1,slug:"laboratorio-2526",activo:true,en_venta:false,fecha_apertura:"2025-01-01",fecha_cierre:null,stripe_price_id:"price_lab"},
  module:{curso_id:1,stripe_price_id:"price_module",fecha_apertura:"2025-01-01",fecha_cierre_venta:null},
  bfOpen:true, sessions:[], promotions:[],
};
globalThis.__courseCheckoutFixture = fixtures;
const stubs = {
  "@/lib/aeeb-promotion":"export const aeebPromotion=async()=>null",
  "@/lib/admin-test":"export const isInternalTest=async()=>false",
  "@/lib/course-opening":"export const openingAccess=async()=>globalThis.__courseCheckoutFixture.access??({allowed:true,priority:false})",
  "next/server": "export const NextResponse={json:(body,options={})=>({body,status:options.status??200})}; export const NextRequest=class {}",
  "stripe": "export default class Stripe { checkout={sessions:{create:async x=>{globalThis.__courseCheckoutFixture.sessions.push(x);return {url:'https://example.invalid/fixture'}}}}; promotionCodes={list:async x=>{globalThis.__courseCheckoutFixture.promotions.push(x);return {data:[{id:'promo_fixture'}]}}}; }",
  "@/lib/supabase-server": "export const createClient=async()=>({auth:{getUser:async()=>({data:{user:null}})}})",
  "@/lib/supabase-admin": "export const createAdminClient=()=>({from:(t)=>({select(){return this},async single(){return {data:globalThis.__courseCheckoutFixture.course}},eq(){return this},async maybeSingle(){return {data:t==='cursos'?globalThis.__courseCheckoutFixture.course:globalThis.__courseCheckoutFixture.module,error:null}}})})",
  "@/lib/scouting-payment-links": "export const SCOUTING_ID=6,SCOUTING_SLUG='scouting-del-analisis-al-plan-de-partido'; export const isScoutingPrice=p=>p==='price_scouting';",
  "@/lib/entidad-origen": "export const buscarEntidad=x=>x==='club'?{slug:'club',codigo:'CLUB'}:null;export const avisoEntidad=()=> 'Aviso entidad';",
  "@/lib/black-friday": "export const BF_PROMO_CODE='BF';export const isBlackFridayOfferOpen=()=>globalThis.__courseCheckoutFixture.bfOpen;",
};
registerHooks({resolve(specifier,context,nextResolve) {
  if (!(specifier in stubs)) return nextResolve(specifier,context);
  return {url:"data:text/javascript,"+encodeURIComponent(stubs[specifier]),shortCircuit:true};
}});
const {POST} = await import("../src/app/api/checkout/route.ts");
const req=(body,cookie={utm_campaign:"fixture",slug:"spoof",kind:"mentoria",modulo_id:"6"})=>({
  json:async()=>body, nextUrl:new URL("https://example.invalid"), cookies:{get:()=>({value:encodeURIComponent(JSON.stringify(cookie))})}
});
test("Laboratorio directo, BF y colaboradores conservan precios/promos y metadatos de origen válidos",async()=>{
  const result=await POST(req({priceId:"price_lab",metadata:{slug:"laboratorio-2526",kind:"mentoria"}}));
  assert.equal(result.status,200);
  let session=fixtures.sessions.at(-1);
  assert.deepEqual(session.line_items,[{price:"price_lab",quantity:1}]);
  assert.deepEqual(session.metadata,{slug:"laboratorio-2526",utm_campaign:"fixture"});
  assert.equal(session.allow_promotion_codes,true);
  assert.equal(session.invoice_creation.enabled,true);
  assert.equal(session.automatic_tax.enabled,true);
  assert.equal((await POST(req({priceId:"price_lab",metadata:{slug:"laboratorio-2526"},promotionCode:"BF"}))).status,200);
  assert.equal(fixtures.promotions.at(-1).code,"BF");
  assert.deepEqual(fixtures.sessions.at(-1).discounts,[{promotion_code:"promo_fixture"}]);
  assert.equal((await POST(req({priceId:"price_lab",metadata:{slug:"laboratorio-2526",entidad:"club"},promotionCode:"CLUB"}))).status,200);
  session=fixtures.sessions.at(-1);
  assert.equal(session.metadata.entidad,"club");
  assert.equal(session.custom_text.submit.message,"Aviso entidad");
  fixtures.bfOpen=false;
  assert.equal((await POST(req({priceId:"price_lab",metadata:{slug:"laboratorio-2526"},promotionCode:"BF"}))).status,400);
  fixtures.bfOpen=true;
});
test("El catálogo y las ventanas controlan compra, no el cliente ni la cookie",async()=>{
  const count=fixtures.sessions.length;
  assert.equal((await POST(req({priceId:"price_fake",metadata:{slug:"laboratorio-2526"}}))).status,400);
  assert.equal((await POST(req({priceId:"price_scouting",metadata:{slug:"laboratorio-2526"}}))).status,400);
  assert.equal((await POST(req({priceId:"price_lab",metadata:{slug:"scouting-del-analisis-al-plan-de-partido"}}))).status,400);
  fixtures.course.activo=false;
  assert.equal((await POST(req({priceId:"price_lab",metadata:{slug:"laboratorio-2526"},promotionCode:"BF"}))).status,400);
  fixtures.course.activo=true;
  assert.equal(fixtures.sessions.length,count);
  assert.equal((await POST(req({priceId:"price_module",metadata:{modulo_id:"2"}}))).status,200);
  assert.equal(fixtures.sessions.at(-1).metadata.modulo_id,"2");
  fixtures.module.fecha_apertura=null;
  assert.equal((await POST(req({priceId:"price_module",metadata:{modulo_id:"2"}}))).status,400);
  fixtures.module.fecha_apertura="2025-01-01";
  fixtures.module.curso_id=6;
  assert.equal((await POST(req({priceId:"price_module",metadata:{modulo_id:"2"}}))).status,400);
});
test("La venta anticipada exige invitación y fija el destinatario",async()=>{
 const order={priceId:"price_lab",metadata:{slug:"laboratorio-2526"}};
 fixtures.access={allowed:false,priority:true};
 assert.equal((await POST(req(order))).status,403);
 fixtures.access={allowed:true,priority:true,email:"fixture@example.invalid"};
 assert.equal((await POST(req(order))).status,200);
 assert.equal(fixtures.sessions.at(-1).customer_email,fixtures.access.email);
 fixtures.access=undefined;
});
