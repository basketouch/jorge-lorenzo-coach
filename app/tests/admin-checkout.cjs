const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("fs");
const state={admin:true,price:9999,priority:false,reserved:0};
const reserve=async()=>{state.reserved++;return "https://checkout.stripe.com/example"};
const db={from(){return this},select(){return this},eq(){return this},maybeSingle:async()=>({data:{activo:true,en_venta:true}})};
const mocks={
  "@/lib/admin-test":{isInternalTest:async()=>state.admin},
  "@/lib/course-opening":{openingAccess:async()=>({allowed:true,priority:state.priority,invitation:"sample"})},
  "@/lib/scouting-source":{scoutingAttribution:()=>({})},
  "@/lib/supabase-admin":{createAdminClient:()=>db},
  "@/lib/scouting-payment-links":{SCOUTING_ID:6,SCOUTING_SLUG:"scouting",scoutingOffer:async()=>({estado:"disponible",precio:state.price,url:"https://buy.stripe.com/example"}),checkoutDecember:reserve,checkoutForInvite:reserve},
  "next/server":{NextResponse:{redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}}
};
const mod={};
new Function("exports","require",ts.transpileModule(fs.readFileSync("src/app/api/checkout/scouting/route.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,k=>mocks[k]);
async function call(){
  const url="https://www.jorgelorenzo.coach/api/checkout/scouting?price="+state.price;
  const r=await mod.POST({url,nextUrl:new URL(url),headers:new Headers({origin:"https://www.jorgelorenzo.coach"})});
  return r.headers.get("location");
}
(async()=>{
  for(const [price,priority] of [[9999,true],[9999,false],[12000,false]]) {
    Object.assign(state,{price,priority,admin:true,reserved:0});
    assert.equal(await call(),"https://www.jorgelorenzo.coach/admin/ventas/prueba?curso=6");
    assert.equal(state.reserved,0);
    state.admin=false;
    assert.equal(await call(),price===9999?"https://checkout.stripe.com/example":"https://buy.stripe.com/example");
    assert.equal(state.reserved,price===9999?1:0);
  }
  console.log("OK · pruebas sin reserva, usuarios reales, invitaciones y tarifa general");
})().catch(err=>{console.error(err);process.exit(1)});
