import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
const stubs={
 "@/lib/supabase-admin":"export const createAdminClient=()=>{throw Error('No database in test')};",
 "@/lib/admin-guard":"export const requireAdmin=()=>{throw Error('No database in test')};",
 "@/lib/scouting-payment-links":"export const SCOUTING_SLUG='scouting-del-analisis-al-plan-de-partido';",
};
registerHooks({resolve(s,c,n){return s in stubs?{url:"data:text/javascript,"+encodeURIComponent(stubs[s]),shortCircuit:true}:n(s,c)}});
const {shareMetadata}=await import("../src/lib/course-share.ts");
const c={slug:"scouting-del-analisis-al-plan-de-partido",titulo:"Scouting",descripcion:"Course",portada_url:"x.jpg"};
test("Only Reyes campaign exact marker changes social preview; no price or deadline; canonical remains",()=>{
 const ordinary=shareMetadata(c);
 for(const marker of [undefined,"12-31-regalo-ultimas-horas","01-01-regalo-reyes-extra",["01-01-regalo-reyes"]])assert.deepEqual(shareMetadata(c,marker),ordinary);
 const gift=shareMetadata(c,"01-01-regalo-reyes");
 assert.equal(gift.title,ordinary.title);assert.deepEqual(gift.alternates,ordinary.alternates);
 assert.equal(gift.openGraph.url,ordinary.openGraph.url+"?utm_content=01-01-regalo-reyes");
 assert(gift.openGraph.images[0].url.endsWith("/scouting/scouting-regalo-social-v1.jpg"));
 assert.equal(gift.openGraph.images[0].width,1200);assert.equal(gift.openGraph.images[0].height,630);
 assert.equal(gift.twitter.title,gift.openGraph.title);assert(!/99,99|120 €|23:59/.test(gift.openGraph.description));
 const other={...c,slug:"other"};assert.deepEqual(shareMetadata(other,"01-01-regalo-reyes"),shareMetadata(other));
});
