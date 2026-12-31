import {createHash} from "node:crypto";
import type {Metadata} from "next";
import {createAdminClient} from "@/lib/supabase-admin";
import {SCOUTING_SLUG} from "@/lib/scouting-payment-links";

export type ShareCourse = {
  social?:{settings:import("./social-settings").Settings;revision:string;photo?:string|null}|null;
  slug:string; titulo:string; portada_url:string|null; descripcion:string|null;
  duracion_texto:string|null; landing_config?:{resumen?:string}|null;
};
const fields="id,slug,titulo,portada_url,descripcion,duracion_texto,landing_config";
export async function publishedCourse(slug:string,photo=false):Promise<ShareCourse|null>{
  const {data,error}=await createAdminClient().from("cursos").select(fields)
    .eq("slug",slug).eq("activo",true).maybeSingle();
  if(error) throw Error("No se pudo consultar la ficha pública");
  return attach(data,photo);
}
export async function previewCourse(id:number):Promise<ShareCourse|null>{
  const {requireAdmin}=await import("@/lib/admin-guard");
  const {admin}=await requireAdmin();
  const {data,error}=await admin.from("cursos").select(fields).eq("id",id).maybeSingle();
  if(error) throw Error("No se pudo consultar la ficha del curso");
  return attach(data,true,true);
}
async function attach(course:(ShareCourse & {id:number})|null,photo:boolean,strict=false){
  if(!course)return null;
  const {data,error}=await createAdminClient().from("course_social_cards")
    .select(photo?"revision,settings,photo":"revision,settings").eq("course_id",course.id).maybeSingle();
  if(error && strict)throw Error("Error de lectura de la tarjeta");
  return {...course,social:data as ShareCourse["social"]};
}
export function shareMetadata(c:ShareCourse,utmContent?:string|string[]):Metadata{
  const site="https://www.jorgelorenzo.coach";
  const url=site+"/cursos/"+encodeURIComponent(c.slug);
  const scouting=c.slug===SCOUTING_SLUG;
  const gift=scouting&&utmContent==="01-01-regalo-reyes";
  const title=scouting?"Scouting de baloncesto · Del análisis al plan de partido":c.titulo.trim();
  const summary=typeof c.landing_config?.resumen==="string"?c.landing_config.resumen.trim():"";
  const text=(summary||c.descripcion?.trim()||"Curso de baloncesto para entrenadores con Jorge Lorenzo.")
    .replace(/<[^>]*>/g,"").replace(/\*\*/g,"").replace(/\s+/g," ");
  const description=scouting?"Aprende con Jorge Lorenzo a analizar al rival, decidir qué entrenar y preparar tu plan de partido. Tres directos, una sesión individual de 45 minutos y grabaciones."
    : text.length>175?text.slice(0,172).replace(/\s+\S*$/,"")+"…":text;
  const social=gift?{title:"Te regalo baloncesto · Scouting con Jorge Lorenzo",description:"Regala formación a un entrenador: tres sesiones en directo y 45 minutos individuales con Jorge Lorenzo."}:{title:c.social?.settings.title||title,description:c.social?.settings.description||description};
  const version=createHash("sha256").update(JSON.stringify([c.social?.revision||1,title,c.portada_url,c.duracion_texto,description])).digest("hex").slice(0,12);
  const image={url:gift?site+"/scouting/scouting-regalo-social-v1.jpg":scouting&&!c.social?site+"/scouting/scouting-social-v1.jpg":url+"/tarjeta?v="+version,
    width:1200,height:630,type:"image/jpeg",alt:social.title+" · Curso de Jorge Lorenzo"};
  return {title:title+" | Jorge Lorenzo",description,alternates:{canonical:url},
    openGraph:{type:"website",locale:"es_ES",siteName:"Jorge Lorenzo Coach",url:gift?url+"?utm_content=01-01-regalo-reyes":url,...social,images:[image]},
    twitter:{card:"summary_large_image",...social,images:[image]}};
}
