const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
const code=ts.transpileModule(fs.readFileSync("src/lib/bunny-catalog.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={},a="00000000-0000-4000-8000-000000000001",b=a.slice(0,-1)+"2";
const folders=[{guid:a,name:"Renamed"}],course={id:6,slug:"scouting-del-analisis-al-plan-de-partido",titulo:"Scouting"};
let row={collection_id:a,reserved_at:new Date().toISOString()},writes=0;
const db={from(table){
  let action,data;
  return {select(){return this},eq(){return this},match(){return this},is(){return this},single(){return this},maybeSingle(){return this},
    insert(v){if(row)return {error:{code:"23505"}};row=v;return {error:null}},update(v){action="update";data=v;return this},
    async throwOnError(){
      if(table==="cursos")return {data:course};
      if(action==="insert"){if(row)throw Error("collision");row=data}
      if(action==="update")row={...row,...data};
      return {data:row};
    }};
}};
async function mock(url,opt){
  assert.ok(url.startsWith("https://video.bunnycdn.com/library/667464/collections"));
  if(opt.method==="POST"){
    writes++;
    assert.equal(JSON.parse(opt.body).name,"CURSO · Scouting · 2027-01");
    folders.push({guid:b,name:JSON.parse(opt.body).name});
    return {ok:true,json:async()=>({guid:b})};
  }
  return {ok:true,json:async()=>({items:[...folders],totalItems:folders.length})};
}
new Function("exports","require","fetch",code)(mod,()=>({streamConfig:()=>({library:"667464",key:"mock"}),uuid:/^[a-f0-9-]{36}$/}),mock);
(async()=>{
 assert.equal(await mod.uploadFolder(db,6),a);
 assert.equal(writes,0);
 await assert.rejects(mod.courseFolder(db,course,[]));
 row=null;
 assert.equal((await mod.courseFolder(db,course,folders)).folder,"");
 assert.equal(writes,0);
 assert.equal(mod.defaultFolderName({...course,slug:"laboratorio-2627"}),"CURSO · El Lab · 26-27");
 const results=await Promise.allSettled([mod.uploadFolder(db,6),mod.uploadFolder(db,6)]);
 assert.ok(results.every(r=>r.value===b));
 assert.equal(await mod.uploadFolder(db,6),b);
 assert.equal(writes,1);
 console.log("Read-only visits, renamed and missing collections, concurrent creation and reuse OK");
})();
