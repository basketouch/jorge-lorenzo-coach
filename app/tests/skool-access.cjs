const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript");
const source=fs.readFileSync("src/app/skool/[slug]/actions.ts","utf8");
const mod={},jar=new Map(),jobs=[],mail=[];
let paid=false,proof="";
const db={
  rpc:async(name,p)=>{
    if(name==="start_skool_check"){proof=p.p_proof;return {data:true}}
    assert.equal(name,"finish_skool_check");
    return {data:proof===p.p_proof?"verified":null};
  },
  from(){return this},select(){return this},eq(){return this},maybeSingle(){return {data:{email:"member@example.invalid"}}}
};
const mocks={"node:crypto":require("node:crypto"),"next/headers":{cookies:async()=>({get:k=>({value:jar.get(k)}),set:(k,v)=>jar.set(k,v),delete:k=>jar.delete(k)}),headers:async()=>new Map()},
  "next/navigation":{redirect:p=>{throw Error(p)}},"next/server":{after:job=>jobs.push(job)},
  "@/lib/supabase-admin":{createAdminClient:()=>db},"@/lib/skool-paid":{paidMember:async()=>paid},
  "@/lib/send-email":{sendEmail:async input=>mail.push(input)}};
new Function("exports","require","process",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,k=>mocks[k],{env:{JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET:"fixture"}});
(async()=>{
 const form=new FormData();form.set("email"," Member@example.invalid ");
 for(paid of [false,true]){
   await assert.rejects(mod.requestCode("test",form),/estado=codigo/);
   await jobs.shift()();
   assert.equal(mail.length,Number(paid));
 }
 assert.equal(mail[0].to,"member@example.invalid");
 form.set("code","000000");await assert.rejects(mod.verifyCode("test",form),/invalido/);
 form.set("code",mail[0].html.match(/\d{6}/)[0]);
 paid=false;await assert.rejects(mod.verifyCode("test",form),/invalido/);
 paid=true;await assert.rejects(mod.verifyCode("test",form),/cursos\/test/);
 assert.equal(jar.get("inv_test"),"verified");
 console.log("OK · pago, gratuito, baja y verificación simulados sin red");
})();
