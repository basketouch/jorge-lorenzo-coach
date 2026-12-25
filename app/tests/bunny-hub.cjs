const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
const code=ts.transpileModule(fs.readFileSync("src/lib/bunny-hub.ts","utf8"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const api={},calls=[];
const db={from:()=>({upsert:(row,opts)=>({throwOnError:()=>calls.push({row,opts})})})};
const mockFetch=async(_,options)=>({ok:true,json:async()=>options.body?JSON.parse(options.body):{
 campaigns:[{id:"campaign"}],emails:[{id:"draft",language:"es",editable:true},{id:"sent",language:"en",editable:false}]
}});
new Function("exports","require","process","fetch",code)(api,
 k=>k==="./bunny-upload"?{uuid:/^request$/}:{createAdminClient:()=>db},
 {env:{JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET:"test"}},mockFetch);
(async()=>{
 assert.equal(api.isVideoOwner({email:"other@example.org",email_confirmed_at:"yes"}),false);
 const base={request:"request",email:"",growth:"",replace:false,url:"https://example.org/video"};
 for(const extra of [{},{email:"sent:en",replace:true},{growth:"unknown"},{email:"draft:en"},{email:"draft:es",replace:true,url:"http://example.org"}]){
   await assert.rejects(api.validateRequest({...base,...extra}));
 }
 for(const extra of [{growth:"campaign"},{email:"sent:en"},{email:"draft:es",growth:"campaign",replace:true}]){
   const job=await api.validateRequest({...base,...extra});
   assert.equal(job.target_url,extra.replace?base.url:null);
   assert.equal(job.language,extra.email==="sent:en"?"en":"es");
   await api.queueVideo("video",job);
 }
 assert.equal(calls.length,3);
 assert.ok(calls.every(c=>c.row.video_id==="video"&&c.opts.ignoreDuplicates));
 console.log("Campaign, email, both, language, non-owner and draft restrictions OK");
})();
