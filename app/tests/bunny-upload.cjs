const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs");
const id="00000000-0000-4000-8000-000000000001";
const db={from(t){assert.equal(t,"bunny_uploads");return this},insert(r){this.record=r;return this},
  update(r){this.change=r;return this},is(){return this},select(){return this},eq(){return this},single(){return this},
  throwOnError(){return {data:{purpose:"scouting-example"}}}};
const exportsForTest={};
let status=6;
const mockFetch=async(url,args)=>{
  assert.equal(args.headers.AccessKey,"test-secret");
  assert.ok(url.startsWith("https://video.bunnycdn.com/library/123/videos"));
  return {ok:true,json:async()=>({guid:id,status,length:60,encodeProgress:100})};
};
const code=ts.transpileModule(fs.readFileSync("src/lib/bunny-upload.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
new Function("exports","require","process","fetch",code)(exportsForTest,k=>k==="node:crypto"?require(k):{createAdminClient:()=>db},
  {env:{BUNNY_STREAM_API_KEY:"test-secret",NEXT_PUBLIC_BUNNY_LIBRARY_ID:"123"}},mockFetch);
(async()=>{
 const signed=await exportsForTest.beginUpload("Prueba","scouting-example","owner");
 assert.equal(signed.headers.VideoId,id);
 assert.equal(signed.headers.AuthorizationSignature.length,64);
 assert.ok(!JSON.stringify(signed).includes("test-secret"));
 assert.equal(db.record.purpose,"scouting-example");
 for(status of [0,1,2,4,5,6,7,8]){
   const v=await exportsForTest.checkVideo(id);
   assert.equal(v.ready,false);
   assert.equal(v.failed,[5,8].includes(status));
 }
 assert.equal(db.change,undefined);
 const sample={status:4,length:31,encodeProgress:100,availableResolutions:"480p,720p,240p,1080p,360p"};
 assert.equal(exportsForTest.isBunnyPlayable(sample),true);
 for(const change of [{length:0},{encodeProgress:99},{availableResolutions:""},{status:5},{status:2}]){
   assert.equal(exportsForTest.isBunnyPlayable({...sample,...change}),false);
 }
 status=3;
 assert.equal((await exportsForTest.checkVideo(id)).ready,true);
 assert.ok(db.change.ready_at);
 assert.equal(db.change.published_at,undefined);
 await assert.rejects(exportsForTest.checkVideo("invalid"));
 console.log("Bunny upload and processing tests passed");
})();
