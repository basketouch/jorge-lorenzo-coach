const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript");
const api={};
const row={reservation:"reserved",invitation:"invited",email:"owner@example.invalid",seat:1,created_at:new Date().toISOString()};
let created=0,deleted=0;
function query(data){
 let match=true,change=null;
 return {select(){return this},eq(k,v){if(row[k]!==v)match=false;return this},is(){return this},lte(){return this},lt(){match=false;return this},
 update(x){change=x;return this},delete(){change="delete";return this},maybeSingle(){return this},single(){return this},
 async throwOnError(){if(match&&change==="delete")deleted++;else if(match&&change)Object.assign(row,change);
 return {data:match?data:null}}};
}
const admin={rpc:(_,args)=>query(args.p_invitation===row.invitation?row:null),from:()=>query([row])};
const code=ts.transpileModule(fs.readFileSync("src/lib/scouting-private.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("exports","require",code)(api,()=>({createAdminClient:()=>admin}));
const session={id:"cs",customer:"cus",status:"open",currency:"eur",amount_total:9999,expires_at:Math.floor(Date.now()/1000)+2400,url:"https://example.invalid"};
const stripe={customers:{create:async input=>{assert.equal(input.email,row.email);return {id:"cus",email:input.email}}},
 checkout:{sessions:{create:async input=>{created++;assert.equal(input.customer,"cus");assert.equal(input.metadata.scouting_reservation,"reserved");return session},retrieve:async()=>session}}};
(async()=>{
 const start=id=>api.privateCheckout(stripe,id,"price","course");
 assert.equal(await start("foreign"),null);
 assert.equal(await start("invited"),session.url);
 assert.equal(await start("invited"),session.url);assert.equal(created,1);
 const paid={...session,status:"complete",payment_status:"paid",metadata:{scouting_reservation:row.reservation},customer_details:{email:row.email}};
 for(const change of [{customer_details:{email:"other@example.invalid"}},{customer:"other"},{id:"other"},{payment_link:"old"},{amount_total:1},{payment_status:"unpaid"}])
   assert.equal(await api.confirmPrivateSeat({...paid,...change}),false);
 session.status="complete";session.payment_status="paid";await api.inventory(stripe);assert.equal(deleted,0);
 assert(await api.confirmPrivateSeat(paid));assert(row.paid_at);
 session.status="expired";session.payment_status="unpaid";row.paid_at=null;await api.inventory(stripe);assert.equal(deleted,1);
 console.log("OK · invitación, sesión, destinatario, importe, repetición y caducidad");
})().catch(e=>{console.error(e);process.exitCode=1});
