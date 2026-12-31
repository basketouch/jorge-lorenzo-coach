const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("fs");
const api={};
new Function("exports",ts.transpileModule(fs.readFileSync("src/lib/course-payment-methods.ts","utf8"),
 {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText)(api);
const price={type:"one_time",currency:"eur",metadata:{klarna:"true"}};
assert.deepEqual(api.limitedMethods(price),["card","klarna"]);
for(const changed of [{metadata:{}},{metadata:{klarna:"false"}},{type:"recurring"},{currency:"usd"}])
  assert.deepEqual(api.limitedMethods({...price,...changed}),["card"]);
const test=config=>api.dynamicKlarna({paymentMethodConfigurations:{list:()=>[config]}});
const good={is_default:true,livemode:true,active:true,card:{available:true},klarna:{available:true}};
(async()=>{
 assert.equal(await test(good),true);
 for(const changed of [{is_default:false},{active:false},{livemode:false},{parent:"other"},{application:"app"},{klarna:{available:false}}])
  assert.equal(await test({...good,...changed}),false);
 console.log("OK · Klarna por precio y Checkout dinámico");
})().catch(e=>{console.error(e);process.exitCode=1});
