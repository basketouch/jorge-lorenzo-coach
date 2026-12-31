const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript");
const api={};
const code=ts.transpileModule(fs.readFileSync("src/lib/scouting-december.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let grant=true, saved=false;
const db={rpc(){return this},maybeSingle(){return this},from(){return this},update(data){saved=data;return this},eq(){return this},is(){return this},select(){return this},single(){return this},throwOnError(){return {data:grant?{reservation:"seat"}:null}}};
new Function("exports","require",code)(api,()=>({createAdminClient:()=>db}));
const {deadline,decemberStock,decemberCheckout}=api;
assert.equal(new Date(deadline).toISOString(),"2026-12-31T23:00:00.000Z");
for(let n=0;n<=9;n++){
 assert.deepEqual(decemberStock(1,n,deadline-1),{discounted:9-n,regular:20});
 assert.deepEqual(decemberStock(1,n,deadline),{discounted:0,regular:29-n});
}
assert.throws(()=>decemberStock(1,10));
let calls=0;
const stripe={checkout:{sessions:{create:async opts=>{calls++;assert.deepEqual(opts.payment_method_types,["card","klarna"]);assert.equal(opts.line_items[0].price,"promo");assert.equal(opts.line_items[0].quantity,1);return {id:"session",status:"open",currency:"eur",amount_total:9999,url:"stripe",expires_at:opts.expires_at}}}}};
(async()=>{
 Date.now=()=>deadline-3600000;
 assert.equal(await decemberCheckout(stripe,"promo","slug"),"stripe");
 assert.equal(saved.session_id,"session");
 grant=false;assert.equal(await decemberCheckout(stripe,"promo","slug"),null);
 grant=true;Date.now=()=>deadline;assert.equal(await decemberCheckout(stripe,"promo","slug"),null);
 assert.equal(calls,1);console.log("OK · 9 plazas, agotamiento, cambio de año y checkout");
})().catch(e=>{console.error(e);process.exit(1)});
