const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("fs");
const code=ts.transpileModule(fs.readFileSync("../integrations/cutsports/scouting-benefit.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let override,handler,claim,licenses,subs,changes,enabled;
const price="pri_01kytmhdqhkst778ackpvjh9rm";
const codeValue="SCOUTING1234567890ABCDEF";
const student=crypto.randomUUID(),email="test@example.invalid";
const db={from(table){
 const q={eq(){return q},is(){return q},or(){return q},select(){return q},single(){return q},maybeSingle(){return q},
 insert(obj){claim=obj;return q},update(obj){Object.assign(claim,obj);return q},
 throwOnError(){return {data:table==="cutsports_licenses"?licenses:claim}}};
 return q;
}};
async function api(url,opts){
 const path=url.split(".com/")[1],body=opts.body&&JSON.parse(opts.body);
 if(body)changes.push({path,body});
 let data;
 if(path.startsWith("customers?"))data=[{id:"ctm",email}];
 else if(path.startsWith("subscriptions?"))data=subs;
 else if(path.startsWith("prices/"))data={status:"active",unit_price:{amount:"19900",currency_code:"EUR"},billing_cycle:{interval:"year",frequency:1},trial_period:path.endsWith(price)?{frequency:30,interval:"day"}:null};
 else if(path==="discounts")data={id:"discount"};
 else if(path==="discounts/discount")data={...changes.find(c=>c.path==="discounts")?.body,times_used:0,status:"active",...override};
 else if(path==="subscriptions/sub")data=body?{discount:body.discount}:subs[0];
 else if(path.startsWith("transactions"))data={id:"txn_test",checkout:{url:"https://cutsports.app/pricing/?_ptxn=txn_test"},customer_id:"ctm",discount_id:"discount",status:"ready",items:[{price:{id:price}}]};
 else throw Error(path);
 return Response.json({data});
}
function init(on=true){
 override={};enabled=on;changes=[];subs=[];licenses=[];claim=null;
 new Function("exports","require","Deno","fetch",code)({},()=>({createClient:()=>db}),{env:{get:k=>k==="SCOUTING_PADDLE_API_KEY"&&!enabled?undefined:"mock"},serve:f=>handler=f},api);
}
async function call(action){
 return (await handler(new Request("https://example.invalid",{method:"POST",headers:{authorization:"Bearer mock"},body:JSON.stringify({action,student,email,code:codeValue})}))).json();
}
(async()=>{
 init(false);assert.equal((await call("inspect")).state,"pending");
 licenses=[{status:"active",billing_kind:"beta"}];assert.equal((await call("inspect")).state,"beta");
 init();assert.equal((await call("inspect")).trial,true);assert.equal(changes.length,1);assert.equal(changes[0].body.code,codeValue);
 assert.equal((await call("buy")).state,"checkout");assert.equal(changes[0].body.amount,"15");assert.equal(changes[0].body.usage_limit,1);
 assert.equal(changes[0].body.recur,false);assert.equal(changes[0].body.enabled_for_checkout,true);
 assert.equal(changes[1].body.items[0].price_id,price);
 await call("buy");assert.equal(changes.length,2);
 init();licenses=[{status:"canceled"}];assert.equal((await call("inspect")).trial,false);
 await call("buy");assert.notEqual(changes[1].body.items[0].price_id,price);
 init();licenses=[{status:"active",paddle_subscription_id:"sub",paddle_price_id:price}];
 subs=[{id:"sub",customer_id:"ctm",status:"active",next_billed_at:"2027-08-01",items:[{price:{id:price},quantity:1}]}];
 assert.equal((await call("buy")).state,"renew");assert.equal(changes.length,0);
 subs[0].discount={id:"other"};assert.equal((await call("renew")).state,"review");assert.equal(changes.length,0);
 delete subs[0].discount;
 assert.equal((await call("renew")).state,"renewed");assert.equal(changes[0].body.enabled_for_checkout,false);assert.equal(changes[1].body.discount.effective_from,"next_billing_period");
 assert.equal(changes[0].body.recur,true);
 assert.equal(changes[0].body.maximum_recurring_intervals,1);
 assert.equal(changes[0].body.usage_limit,1);
 assert.equal(changes[1].body.proration_billing_mode,"do_not_bill");
 assert.equal((await call("renew")).state,"used");assert.equal(changes.length,2);
 const activeLicenses=licenses,activeSubs=subs;
 for(const invalid of [{recur:false},{maximum_recurring_intervals:null},{maximum_recurring_intervals:2},{enabled_for_checkout:true},{type:"flat"},{restrict_to:[]}]){
   init();licenses=activeLicenses;subs=activeSubs;override=invalid;
   assert.equal((await call("inspect")).state,"renew");assert.equal(changes.length,0);
   assert.equal((await call("renew")).state,"review");assert.equal(changes.length,1);
   override={};assert.equal((await call("renew")).state,"renewed");assert.equal(changes.length,2);
 }
 console.log("CutSports OK");
})().catch(e=>{console.error(e);process.exit(1)});
