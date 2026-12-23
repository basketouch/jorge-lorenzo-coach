const assert = require("node:assert/strict");
const ts=require("typescript");
require.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(require("node:fs").readFileSync(p,"utf8"),{compilerOptions:{module:1,target:9,esModuleInterop:true}}).outputText,p);
const {programa,minutosPrograma}=require("../src/lib/edicion-directos.ts");
const {seguimiento}=require("../src/lib/scouting-seguimiento.ts");
const {textoCertificado}=require("../src/lib/certificado.ts");
const {generarCertificadoPdf}=require("../src/lib/certificado-pdf.ts");
const directo={leccion_id:91,fecha_inicio:"2026-07-12T22:30:00Z",duracion_minutos:60,estado:"finalizada"};
const tablas={
 lecciones_curso:[{id:91,titulo:"Ejemplo",video_id:"nuevo"}],
 lecciones_directo:[directo],
 curso_daily:[],curso_asistencia:[{curso_id:11,user_id:"uno",leccion_id:91}],
 curso_visionado:[{curso_id:10,user_id:"uno",leccion_id:91,video:"anterior",porcentaje:100}]
};
const db={from(t){
 let data=tablas[t];
 return {select(){return this},eq(){return this},order(){return this},in(){return this},
 match(f){data=data.filter(r=>r.curso_id===f.curso_id);return this},throwOnError(){return {data}}};
}};
(async()=>{
 const config={curso_id:10,nombre:"Curso · Edición 1",directo:80,grabacion:90,lecciones:[91],certificado:true};
 assert.equal(await programa(db,11,config),null);
 assert.equal(await programa(db,10,{...config,lecciones:[91,92]}),null);
 const e=await programa(db,10,config);
 assert.equal(e.sesiones[0].fecha,"2026-07-13");
 assert.equal(minutosPrograma(e),60);
 const control=()=>seguimiento(db,[],false,e);
 assert(!(await control()).estado("uno",91).completa);
 tablas.curso_visionado[0].video="nuevo";
 assert((await control()).estado("uno",91).completa);
 assert((await control()).abierto);
 directo.estado="cancelada";
 assert(!(await control()).abierto);
 const ficha={nombre:config.nombre,sesiones:1};
 assert.equal(textoCertificado(60,10,ficha).curso,config.nombre);
 assert.equal(textoCertificado(360,6).totalLabel,"6 h 45 min");
 const pdf=await generarCertificadoPdf({cursoId:10,ficha,nombre:"Alumno de prueba",codigo:"TEST123456",minutosVideo:60,minutosSesion:0,emitidoEn:"2026-12-23",url:"https://example.org"});
 assert(pdf.length>1000);
})().catch(err=>{console.error(err);process.exitCode=1});
