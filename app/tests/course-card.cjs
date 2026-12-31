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
 const {initial,parseSettings}=load("src/lib/social-settings.ts");
 assert.throws(()=>parseSettings(JSON.stringify({...initial,x:-1})));
 const settings=parseSettings(JSON.stringify({...initial,title:"El bloqueo directo",subtitle:"Del vídeo al entrenamiento",footer:"Jorge Lorenzo",description:"Una tarea de 3x3",zoom:140,x:65}));
 const custom={...c,social:{settings,revision:"test"}};
 const updated=shareMetadata(custom);
 assert.equal(m.title,updated.title);
 assert.equal(m.description,updated.description);
 assert.equal(updated.twitter.title,settings.title);
 assert.equal(updated.openGraph.description,settings.description);
 assert.notEqual(updated.openGraph.images[0].url,m.openGraph.images[0].url);
 const changed=Buffer.from(await (await courseCard(custom,true)).arrayBuffer());
 assert.equal((await sharp(changed).metadata()).width,1200);
 const uploaded={...custom,social:{...custom.social,photo:changed.toString("base64")}};
 const withPhoto=Buffer.from(await (await courseCard(uploaded,true)).arrayBuffer());
 assert(!changed.equals(withPhoto));
 const r=await courseCard(c,true);
 assert.match(r.headers.get("cache-control"),/no-store/);
 const buf=Buffer.from(await r.arrayBuffer());
 assert(!changed.equals(buf));
 const {width,height,format}=await sharp(buf).metadata();
 assert.deepEqual([width,height,format],[1200,630,"jpeg"]);
 if(process.env.CARD_DIR)fs.writeFileSync(process.env.CARD_DIR+"/"+slug+".jpg",buf);
 console.log(slug,buf.length);
}
})().catch(err=>{console.error(err);process.exit(1)});
