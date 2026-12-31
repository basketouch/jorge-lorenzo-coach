import {createClient} from "npm:@supabase/supabase-js@2";
const prices=["pri_01kytmhdqhkst778ackpvjh9rm","pri_01kzp5tj5knkhg903whx7tsp9q"];
const key=Deno.env.get("SCOUTING_PADDLE_API_KEY");
const auth=Deno.env.get("SCOUTING_CUT_SECRET");
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function paddle(path:string,body?:unknown,method="POST"){
 const r=await fetch("https://api.paddle.com/"+path,{method:body?method:"GET",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});
 const v=await r.json();
 if(!r.ok)throw Error(v.error?.code||"paddle");
 return v.data;
}
Deno.serve(async req=>{
 if(!auth||req.method!=="POST"||req.headers.get("authorization")!=="Bearer "+auth)return json({},403);
 const input=await req.json();

 if(!key&&input.action==="check")return json({state:"pending"});
 if(input.action==="check"){
   const results=await Promise.all([...prices.map(p=>"prices/"+p),"discounts?per_page=1","subscriptions?per_page=1","transactions?per_page=1","customers?per_page=1"].map(async path=>{
     try{const x=await paddle(path);return [path,x.unit_price||"ok",x.trial_period]}catch(e){return [path,String(e)]}
   }));
   return json(results);
 }
 const {student,email,action,code}=input;
 if(!/^[a-f0-9-]{36}$/.test(student)||!email?.includes("@")||!["inspect","renew","buy"].includes(action))return json({},400);
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
 const claims=()=>db.from("scouting_cutsports_claims");
 const lock=crypto.randomUUID();
 let locked=false;
 const update=async(fields:Record<string,unknown>)=>{
   await claims().update(fields).eq("student",student).eq("lock_id",lock).select("student").single().throwOnError();
 };
 try{
   const {data:licenses}=await db.from("cutsports_licenses").select("status,billing_kind,paddle_subscription_id,paddle_price_id,paddle_customer_id").eq("product","cutsports-pro").eq("email",email).throwOnError();
   const active=(licenses||[]).filter(l=>["trialing","active","past_due","paused"].includes(l.status));
   const {data:prior}=await claims().select("*").eq("student",student).maybeSingle().throwOnError();
   if(prior?.claimed_at)return json({state:"used"});
   if(prior&&prior.email!==email)return json({state:"review"});
   if(active.length===1&&active[0].billing_kind==="beta")return json({state:"beta"});
   if(active.length>1||active.some(l=>!prices.includes(l.paddle_price_id)||!l.paddle_subscription_id||!["active","trialing"].includes(l.status)))return json({state:"review"});
   if(!key)return json({state:"pending"});
   const customers=await paddle("customers?email="+encodeURIComponent(email));
   if(customers.length>1||customers.some((c:{email:string})=>c.email.toLowerCase()!==email))return json({state:"review"});
   let customer=customers[0]?.id;
   const subs=customer?await paddle("subscriptions?customer_id="+customer+"&per_page=200"):[];
   const related=subs.filter((s:any)=>s.items.some((i:any)=>[...prices,"pri_01m1zear364mh54q5b91gt94k4","pri_01m1zebsg2vkb9b3xy25a0ns65"].includes(i.price.id)));
   const current=related.filter((s:any)=>s.status!=="canceled");
   const sub=current[0];
   if(prior?.transaction_id){
     const tx=await paddle("transactions/"+prior.transaction_id);
     if(["completed","paid","billed"].includes(tx.status)){
       await claims().update({claimed_at:new Date().toISOString()}).eq("student",student).is("claimed_at",null).throwOnError();
       return json({state:"used"});
     }
     if(sub||active.length||!customer||tx.customer_id!==customer||tx.discount_id!==prior.discount_id||!["draft","ready"].includes(tx.status))return json({state:"review"});
     return action==="buy"?checkout(tx):json({state:"buy",trial:tx.items[0].price.id===prices[0]});
   }
   if(subs.length>=200||current.length!==active.length||sub&&(sub.id!==active[0].paddle_subscription_id||sub.customer_id!==customer||sub.items.length!==1||sub.items[0].quantity!==1||!prices.includes(sub.items[0].price.id)||!["active","trialing"].includes(sub.status)||sub.scheduled_change||!sub.next_billed_at))return json({state:"review"});
   if(sub?.discount){
     if(sub.discount.id!==prior?.discount_id)return json({state:"review"});
     await claims().update({claimed_at:new Date().toISOString(),subscription_id:sub.id}).eq("student",student).throwOnError();
     return json({state:"used"});
   }
   const trial=!licenses?.length&&!related.length;
   const priceId=sub?.items[0].price.id||prices[trial?0:1];
   const price=await paddle("prices/"+priceId);
   if(price.status!=="active"||price.unit_price.amount!=="19900"||price.unit_price.currency_code!=="EUR"||price.billing_cycle?.interval!=="year"||price.billing_cycle.frequency!==1||(!sub&&(trial?(price.trial_period?.interval!=="day"||price.trial_period.frequency!==30):!!price.trial_period)))return json({state:"review"});
   const state=sub?"renew":"buy";
   if(action!==state&&(action!=="inspect"||sub))return json({state,trial,date:sub?.next_billed_at});
   if(!/^SCOUTING[A-F0-9]{16}$/.test(code))return json({state:"retry"});
   if(!prior)await claims().insert({student,email}).throwOnError();
   const {data:row}=await claims().update({lock_id:lock,locked_until:new Date(Date.now()+180000).toISOString()}).eq("student",student).eq("email",email).is("claimed_at",null).is("transaction_id",null).or("locked_until.is.null,locked_until.lt."+new Date().toISOString()).select("*").maybeSingle().throwOnError();
   if(!row)return json({state:"retry"});
   locked=true;
   let discount=row.discount_id;
   if(!discount){
     const created=await paddle("discounts",{description:"Scouting · CutSports Pro anual",type:"percentage",amount:"15",recur:!!sub,...(sub?{maximum_recurring_intervals:1}:{}),usage_limit:1,enabled_for_checkout:!sub,...(sub?{custom_data:{scouting_code:code}}:{code}),restrict_to:prices});
     discount=created.id;
     await update({discount_id:discount});
   }
   if(row.discount_id||sub){
     const existing=await paddle("discounts/"+discount);
     if(existing.times_used>0)return json({state:"used"});
     if(existing.status!=="active"||existing.amount!=="15"||existing.type!=="percentage"||existing.usage_limit!==1)return json({state:"review"});
     if(sub){
       // Only a private, single-period discount may be attached to a renewal.
       if(existing.recur!==true||existing.maximum_recurring_intervals!==1||
          existing.enabled_for_checkout!==false||existing.custom_data?.scouting_code!==code||
          !existing.restrict_to?.includes(priceId))return json({state:"review"});
     }else if(existing.recur!==false||existing.code?.toUpperCase()!==code)return json({state:"review"});
   }
   if(action==="inspect")return json({state,trial});
   if(sub){
     const fresh=await paddle("subscriptions/"+sub.id);
     if(fresh.discount||fresh.updated_at!==sub.updated_at)return json({state:"review"});
     const changed=await paddle("subscriptions/"+sub.id,{discount:{id:discount,effective_from:"next_billing_period"},proration_billing_mode:"do_not_bill"},"PATCH");
     if(changed.discount?.id!==discount)return json({state:"review"});
     await update({subscription_id:sub.id,claimed_at:new Date().toISOString()});
     return json({state:"renewed",date:changed.next_billed_at});
   }
   if(!customer)customer=(await paddle("customers",{email})).id;
   const tx=await paddle("transactions",{items:[{price_id:priceId,quantity:1}],customer_id:customer,discount_id:discount,collection_mode:"automatic",checkout:{url:"https://cutsports.app/pricing/"}});
   await update({transaction_id:tx.id});
   if(tx.discount_id!==discount||tx.customer_id!==customer)return json({state:"review"});
   return checkout(tx);
 }catch(e){
   console.error("scouting benefit",e instanceof Error?e.message.slice(0,60):"db");
   return json({state:"retry"});
 }finally{
   if(locked)await claims().update({locked_until:null,lock_id:null}).eq("student",student).eq("lock_id",lock);
 }
});
function checkout(tx:{id:string;checkout?:{url:string}}){
 const expected="https://cutsports.app/pricing/?_ptxn="+tx.id;
 return tx.checkout?.url===expected?json({state:"checkout",url:expected}):json({state:"review"});
}
