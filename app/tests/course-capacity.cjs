const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("fs");
const api={};
new Function("exports","require",ts.transpileModule(fs.readFileSync("src/lib/course-capacity.ts","utf8"),
 {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(api,()=>({}));
const calc=(used,held=0,general=true)=>api.allocation({capacity:30,priority:10,amount:12000,general,used,held});
assert.equal(calc(0,0,false).limit,20);
assert.equal(calc(0).limit,30);
assert.equal(calc(10).limit,20);
assert.equal(calc(6).limit,24);
assert.deepEqual(calc(8,2),{limit:22,held:2,paid:6,released:2});
assert.equal(calc(7,0).limit,23);
for(let used=0;used<=10;used++)for(let held=0;held<=used;held++){
 const x=calc(used,held);
 assert.equal(x.limit+x.held+x.paid,30);
}
assert.throws(()=>calc(11));assert.throws(()=>calc(5,6));
let calls=0;
const stripe={paymentLinks:{update:async(id,body,options)=>{
 assert.equal(options.idempotencyKey,"rollover-link-"+body.restrictions.completed_sessions.limit);
 calls++;return body;
}}};
const link=(limit,count,active=true)=>({id:"link",active,restrictions:{completed_sessions:{limit,count}}});
(async()=>{
 await api.expandLink(stripe,link(20,0),22);
 await api.expandLink(stripe,link(22,5),22);
 assert.equal(calls,1);
 await api.expandLink(stripe,link(22,22,false),23);
 assert.equal(calls,2);
 await assert.rejects(api.expandLink(stripe,link(23,5,false),24));
 await assert.rejects(api.expandLink(stripe,link(23,5),22));
 console.log("OK · 66 combinaciones, límite acumulado, pausa manual y reintentos");
})().catch(e=>{console.error(e);process.exitCode=1});
