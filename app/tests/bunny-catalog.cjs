const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
const code=ts.transpileModule(fs.readFileSync("src/lib/bunny-catalog.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={},a="00000000-0000-4000-8000-000000000001",b=a.slice(0,-1)+"2";
let writes=0,folder="",name="Lab";
async function mock(url,opt){
 const path=new URL(url);
 assert.equal(path.origin,"https://video.bunnycdn.com");
 const result=data=>({ok:true,json:async()=>data});
 if(opt.method==="POST"){
   writes++;
   const body=JSON.parse(opt.body);
   if(body.collectionId)folder=body.collectionId;
   if(body.name)name=body.name;
   return result({guid:b,success:true});
 }
 if(path.pathname.endsWith("/collections"))return result({totalItems:1,items:[{guid:a,name}]});
 if(path.pathname.endsWith("/videos"))return result({totalItems:2,items:[{guid:path.searchParams.get("page")==="1"?a:b}]});
 return result({collectionId:folder,name});
}
new Function("exports","require","fetch",code)(mod,()=>({streamConfig:()=>({library:"1",key:"mock"}),uuid:/^[a-f0-9-]{36}$/}),mock);
(async()=>{
 assert.equal((await mod.list("videos")).length,2);
 assert.equal(writes,0);
 assert.equal(await mod.changeFolder("create","","lab",""),false);
 assert.equal(await mod.changeFolder("move",b,a,"stale"),false);
 assert.equal(await mod.changeFolder("rename",a,"New","stale"),false);
 assert.equal(writes,0);
 assert.ok(await mod.changeFolder("rename",a,"Curso","Lab"));
 assert.ok(await mod.changeFolder("move",b,a,""));
 assert.ok(await mod.changeFolder("create","","Pruebas",""));
 assert.equal(writes,3);
 console.log("Catalog pagination, read-only sync, conflicts and simulated folder operations OK");
})();
