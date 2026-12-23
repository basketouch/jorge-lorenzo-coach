import type { SupabaseClient } from "@supabase/supabase-js";
import { definirEdicion, type Edicion } from "./asistencia-curso";

export type Programa = Edicion & { certificado:boolean };
export type Config = { curso_id:number; nombre:string; directo:number; grabacion:number; lecciones:number[]; certificado:boolean };

export async function configuracion(db:SupabaseClient, id:number):Promise<Config|null> {
  if ([2,6].includes(id)) return null;
  const {data}=await db.from("curso_ediciones").select("*").eq("curso_id",id).maybeSingle().throwOnError();
  return data;
}

export async function agendaCurso(db:SupabaseClient,id:number) {
  const {data}=await db.from("lecciones_curso").select("id,titulo,modulos!inner(curso_id)").eq("modulos.curso_id",id).throwOnError();
  if (!data.length) return [];
  const {data:agenda}=await db.from("lecciones_directo").select("leccion_id,fecha_inicio,duracion_minutos,estado")
    .in("leccion_id",data.map(l=>l.id)).order("fecha_inicio").throwOnError();
  return agenda.filter(d=>d.fecha_inicio && d.duracion_minutos>0).map(d=>({
    id:Number(d.leccion_id), titulo:String(data.find(l=>l.id===d.leccion_id)?.titulo),
    fecha:new Date(d.fecha_inicio).toLocaleDateString("sv-SE",{timeZone:"Europe/Madrid"}),
    minutos:Number(d.duracion_minutos), cancelada:d.estado==="cancelada"
  }));
}

export async function programa(db:SupabaseClient, id:number, config?:Config|null):Promise<Programa|null> {
  const e=config===undefined ? await configuracion(db,id) : config;
  if (!e || e.curso_id!==id || [2,6].includes(id)) return null;
  const sesiones=(await agendaCurso(db,id)).filter(s=>e.lecciones.includes(s.id));
  if (sesiones.length!==e.lecciones.length) return null;
  return {...definirEdicion({cursoId:id,nombre:e.nombre,directo:e.directo,grabacion:e.grabacion,sesiones}),certificado:e.certificado};
}

export const minutosPrograma=(e:Programa)=>e.sesiones.reduce((total,s)=>total+s.minutos,0);
