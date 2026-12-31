const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("fs"),sharp=require("sharp");
function load(path){
 const exports={};
 const js=ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function("exports","require",js)(exports,key=>key.startsWith("@/")?{SCOUTING_SLUG:"scouting-del-analisis-al-plan-de-partido"}:require(key));
 return exports;
}
const {courseCard}=load("src/lib/course-card.tsx"),{shareMetadata}=load("src/lib/course-share.ts");
(async()=>{
for(const [slug,titulo,duracion_texto] of [
 ["laboratorio-2526","El Lab. del Entrenador 25/26","24 horas"],
 ["laboratorio-2627","El Lab. del Entrenador 26/27","9 meses"],
 ["en-la-formacion-y-en-la-elite","En la Formación y en la Élite",null],
 ["nuevo","Construcción de una defensa de equipo: del 1x1 al 5x5","12 horas"],
 ["scouting-del-analisis-al-plan-de-partido","Scouting",null]
]){
 const c={slug,titulo,duracion_texto,portada_url:"https://invalid.invalid/?token=PRIVATE"};
 const m=shareMetadata(c);
 assert(!JSON.stringify(m).includes("PRIVATE"));
 assert.equal(m.openGraph.images[0].url,m.twitter.images[0].url);
 if(slug==="nuevo")assert.notEqual(m.openGraph.images[0].url,shareMetadata({...c,titulo:"Otro"}).openGraph.images[0].url);
 const r=await courseCard(c,true);
 assert.match(r.headers.get("cache-control"),/no-store/);
 const buf=Buffer.from(await r.arrayBuffer());
 const {width,height,format}=await sharp(buf).metadata();
 assert.deepEqual([width,height,format],[1200,630,"jpeg"]);
 if(process.env.CARD_DIR)fs.writeFileSync(process.env.CARD_DIR+"/"+slug+".jpg",buf);
 console.log(slug,buf.length);
}
})().catch(err=>{console.error(err);process.exit(1)});
