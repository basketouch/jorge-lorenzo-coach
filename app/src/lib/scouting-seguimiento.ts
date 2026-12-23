import { acreditada, type Edicion } from "./asistencia-curso";
import { scouting } from "./scouting-edicion";
import type { SupabaseClient } from "@supabase/supabase-js";
import { leerDaily, segundosEnSala } from "./daily";

export const SESIONES_SCOUTING = scouting.sesiones.map(s => s.id);
type Directo={leccion_id:number;fecha_inicio:string;duracion_minutos:number;estado:string};
const inicio=(d:Directo)=>Math.floor(Date.parse(d.fecha_inicio)/1000);
const fin=(d:Directo)=>inicio(d)+d.duracion_minutos*60;

export function apertura(directos:Directo[], horas?:number[], ahora=Date.now()){
  const indice=scouting.sesiones.length-1;
  const ultima=scouting.sesiones[indice];
  const ultimoDirecto=directos.find(d=>d.leccion_id===ultima.id);
  if(ultimoDirecto?.estado==="cancelada") return false;
  const hora=horas?.[indice];
  const dia=Date.parse(ultima.fecha+"T00:00:00+01:00");
  const cierre=ultimoDirecto ? fin(ultimoDirecto)*1000 :
    hora ? dia+(hora*60+ultima.minutos)*60000 : dia+86400000;
  return ahora>=Math.max(cierre,dia);
}

export async function seguimiento(admin:SupabaseClient,ids:string[],forzar=false, edicion:Edicion=scouting){
  const original=edicion.cursoId===scouting.cursoId;
  const lecciones=edicion.sesiones.map(s=>s.id);
  const filtro=original?{}:{curso_id:edicion.cursoId};
  const [agenda,definitivo,manual,videos,bunny,daily]=await Promise.all([
    admin.from("lecciones_directo").select("leccion_id,fecha_inicio,duracion_minutos,estado").in("leccion_id",lecciones).throwOnError(),
    original ? admin.from("scouting_horario").select("horas").eq("curso_id",scouting.cursoId).maybeSingle().throwOnError() : {data:null},
    admin.from(original?"scouting_asistencia":"curso_asistencia").select("user_id,leccion_id").match(filtro).in("user_id",ids).in("leccion_id",lecciones).throwOnError(),
    admin.from("lecciones_curso").select("id,video_id").in("id",lecciones).throwOnError(),
    admin.from(original?"scouting_visionado":"curso_visionado").select("user_id,leccion_id,video,porcentaje").match(filtro).in("user_id",ids).in("leccion_id",lecciones).throwOnError(),
    admin.from(original?"scouting_daily":"curso_daily").select("*").match(filtro).in("user_id",ids).in("leccion_id",lecciones).throwOnError(),
  ]);
  const directos:Directo[]=agenda.data??[];
  const datos=daily.data??[];
  const avisos:number[]=[];
  await Promise.all(directos.map(async d=>{
    if(d.estado==="cancelada" || fin(d)>Date.now()/1000 || !ids.length) return;
    const coincide=(r:typeof datos[number])=>r.leccion_id===d.leccion_id && Date.parse(r.inicio)===Date.parse(d.fecha_inicio) && r.minutos===d.duracion_minutos;
    if(!forzar && ids.every(u=>datos.some(r=>r.user_id===u && coincide(r) &&
      (Date.parse(r.actualizado)>=fin(d)*1000+3600000 || Date.now()-Date.parse(r.actualizado)<120000)))) return;
    try{
      const registros=await leerDaily(d.leccion_id,inicio(d),fin(d));
      if(!registros.some(r=>ids.includes(r.user_id??"")) && !registros.some(r=>r.user_id && /^[0-9a-f-]{36}$/i.test(r.user_id))) throw Error("Sin registros identificados");
      const rows=ids.map(user_id=>({...filtro,user_id,leccion_id:d.leccion_id,inicio:d.fecha_inicio,minutos:d.duracion_minutos,
        segundos:segundosEnSala(registros,user_id,inicio(d),fin(d)),actualizado:new Date().toISOString()}));
      await admin.from(original?"scouting_daily":"curso_daily").upsert(rows).throwOnError();
      datos.unshift(...rows);
    }catch{ avisos.push(d.leccion_id); }
  }));
  function estado(user:string,id:number){
    const d=directos.find(d=>d.leccion_id===id && d.estado!=="cancelada");
    const registro=d && datos.find(r=>r.user_id===user && r.leccion_id===id && Date.parse(r.inicio)===Date.parse(d.fecha_inicio) && r.minutos===d.duracion_minutos);
    const vivo=registro && d ? Math.floor(registro.segundos*100/(d.duracion_minutos*60)) : null;
    const video=videos.data?.find(v=>v.id===id)?.video_id;
    const grabado=video ? bunny.data?.find(v=>v.user_id===user && v.leccion_id===id && v.video===video)?.porcentaje??0 : null;
    const excepcion=manual.data?.some(r=>r.user_id===user && r.leccion_id===id);
    return {vivo,grabado,manual:!!excepcion,completa:acreditada(edicion,vivo,grabado,!!excepcion)};
  }
  return {estado,avisos,abierto:original ? apertura(directos,definitivo.data?.horas) : lecciones.every(id=>directos.some(d=>d.leccion_id===id && d.estado!=="cancelada" && fin(d)*1000<=Date.now()))};
}
