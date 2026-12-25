import {streamConfig,uuid,isBunnyPlayable} from "./bunny-upload";
import {entidades} from "@/data/entidades";
import {collaborationVideos} from "./collaboration-analytics";
import {analysisVideoId} from "./analysis-video";
import type {createAdminClient} from "./supabase-admin";

type Folder={guid:string;name:string};
type Clip={guid:string;title:string;collectionId:string|null;length:number;status:number;encodeProgress:number;availableResolutions:string};
type Usage={label:string;url:string};
async function api(path:string,body?:object){
  const {library,key}=streamConfig();
  const response=await fetch("https://video.bunnycdn.com/library/"+library+"/"+path,{
    headers:{AccessKey:key,Accept:"application/json","Content-Type":"application/json"},
    method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
    cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok) throw Error("Bunny "+response.status);
  const result=await response.json();
  if(result.success===false) throw Error("Bunny rejected operation");
  return result;
}
export async function list<T extends {guid:string}>(resource:"videos"|"collections"){
  const items=new Map<string,T>();
  for(let page=1;;page++){
    const data=await api(resource+"?itemsPerPage=100&page="+page+"&orderBy=date");
    const previous=items.size;
    for(const entry of data.items){
      if(!uuid.test(entry.guid)) throw Error("Invalid identifier");
      items.set(entry.guid,entry);
    }
    if(items.size===data.totalItems) return [...items.values()];
    if(previous===items.size||items.size>data.totalItems) throw Error("Incomplete catalog");
  }
}

export async function changeFolder(action:string,id:string,value:string,previous:string){
  const folders=await list<Folder>("collections");
  if(action==="move" && uuid.test(id) && folders.some(f=>f.guid===value)){
    const video=await api("videos/"+id);
    if((video.collectionId||"")!==previous || previous===value) return false;
    await api("videos/"+id,{collectionId:value});
    return (await api("videos/"+id)).collectionId===value;
  }
  const name=value.trim().normalize("NFC");
  if(!name||name.length>120||folders.some(f=>f.guid!==id&&f.name.trim().localeCompare(name,"es",{sensitivity:"base"})===0))return false;
  if(action==="create"&&!id) return !!(await api("collections",{name})).guid;
  if(action==="rename"&&uuid.test(id)&&folders.some(f=>f.guid===id&&f.name===previous)){
    await api("collections/"+id,{name});
    return (await api("collections/"+id)).name===name;
  }
  return false;
}

async function hubUses():Promise<(Usage & {video:string})[]>{
  const key=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!key)throw Error("Hub unavailable");
  const res=await fetch("https://hub.basketouch.com/api/communications/video-usage",{
    headers:{Authorization:"Bearer "+key},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)
  });
  if(!res.ok)throw Error("Hub "+res.status);
  const refs=await res.json();
  if(!Array.isArray(refs)) throw Error("Invalid Hub response");
  return refs;
}

export async function catalog(db:ReturnType<typeof createAdminClient>){
  const {library}=streamConfig();
  const [folders,clips,live,hub]=await Promise.all([list<Folder>("collections"),list<Clip>("videos"),analysisVideoId(),hubUses().catch(()=>null)]);
  const uses=new Map<string,Usage[]>();
  function add(id:string,label:string,url:string){
    if(!id)return;
    const refs=uses.get(id)||[];
    if(!refs.some(r=>r.label===label&&r.url===url))refs.push({label,url});
    uses.set(id,refs);
  }
  const [courses,modules,lessons,uploads,community]=await Promise.all([
    db.from("cursos").select("id,titulo,slug,videos_preview").order("id").limit(1000),
    db.from("modulos").select("id,titulo,curso_id").order("id").limit(1000),
    db.from("lecciones_curso").select("id,titulo,video_id,modulo_id,es_preview").not("video_id","is",null).order("id").limit(1000),
    db.from("bunny_uploads").select("video_id,ready_at,purpose").eq("library_id",library).order("created_at").limit(1000),
    db.from("community_items").select("title,video_url").not("video_url","is",null).limit(1000)
  ]);
  const incomplete=[courses,modules,lessons,uploads,community].some(r=>r.error||!r.data||r.data.length>=1000);
  for(const l of lessons.data||[]){
    const m=modules.data?.find(x=>x.id===l.modulo_id);
    const c=courses.data?.find(x=>x.id===m?.curso_id);
    add(l.video_id,[c?.titulo,m?.titulo,l.titulo].filter(Boolean).join(" · "),c?"/admin/cursos/"+c.id:"/admin/cursos");
    if(l.es_preview&&c)add(l.video_id,"Vista previa · "+l.titulo,"/preview/"+c.slug+"/"+l.id);
  }
  for(const c of courses.data||[])for(const v of c.videos_preview||[])add(v.id,"Presentación · "+c.titulo,"/cursos/"+c.slug);
  for(const e of entidades)for(const v of collaborationVideos(e.slug))add(v.id,"Colaboración · "+e.nombre,"/colaboraciones/"+e.slug);
  for(const id of ["1fb67132-41e2-44f4-b0ea-f527aa066a85","d6446f73-61b6-4524-9464-e93f5187b13e","5b6fa10c-20b4-440e-aba1-769c7371736a"]){
    add(id,"Black Friday · El Lab","/black-friday-laboratorio");
    if(!id.startsWith("5b6"))add(id,"Temario · El Lab","/cursos/laboratorio-2526/temario");
  }
  for(const r of hub||[])add(r.video,r.label,"https://hub.basketouch.com"+r.url);
  const analysis="/analisis/del-video-al-entrenamiento";
  if(live)add(live,"Análisis publicado",analysis);
  const videos=clips.map(v=>{
    const id=v.guid;
    const upload=uploads.data?.find(u=>u.video_id===id);
    const campaign=upload?.purpose==="scouting-example";
    if(campaign&&upload.ready_at)add(id,"Scouting · Vista privada",analysis+"?preview=1&video="+id);
    for(const item of community.data||[])if(item.video_url?.includes(id))add(id,"Comunidad · "+item.title,"");
    return {id,title:v.title,folder:v.collectionId||"",seconds:v.length,ready:isBunnyPlayable(v),failed:[5,8].includes(v.status),uses:uses.get(id)||[],campaign,check:!!upload&&!upload.ready_at};
  });
  return {folders,videos,library,live,hubDown:!hub,incomplete,updated:Date.now()};
}
export type Catalog=Awaited<ReturnType<typeof catalog>>;

type Course={id:number;slug:string;titulo:string};
export function defaultFolderName(course:Course){
  if(course.slug==="laboratorio-2627")return "CURSO · El Lab · 26-27";
  if(course.slug==="scouting-del-analisis-al-plan-de-partido")return "CURSO · Scouting · 2027-01";
  return "CURSO · "+course.titulo.trim().slice(0,90)+" · "+course.id;
}
type DB=ReturnType<typeof createAdminClient>;
export async function courseFolder(db:DB,course:Course,folders:Folder[]){
  const {library}=streamConfig();
  const {data}=await db.from("bunny_course_folders").select("collection_id,reserved_at")
    .eq("library_id",library).eq("course_id",course.id).maybeSingle().throwOnError();
  const name=defaultFolderName(course);
  const matches=folders.filter(f=>data?.collection_id?f.guid===data.collection_id:f.name.normalize()===name.normalize());
  if(matches.length>1 || (data?.collection_id&&!matches.length))throw Error("Check course folder");
  return {id:course.id,folder:matches[0]?.guid||"",name:matches[0]?.name||name,reservation:data?.reserved_at};
}

// Only reserve or create a collection when an administrator actually starts uploading.
export async function uploadFolder(db:DB,id:number){
  const {library}=streamConfig();
  const {data:course}=await db.from("cursos").select("id,slug,titulo").eq("id",id).single().throwOnError();
  const target=await courseFolder(db,course,await list<Folder>("collections"));
  const key={library_id:library,course_id:id};
  if(target.folder){
    if(!target.reservation)await db.from("bunny_course_folders").insert({...key,collection_id:target.folder}).throwOnError();
    else await db.from("bunny_course_folders").update({collection_id:target.folder}).match(key).is("collection_id",null).throwOnError();
    return target.folder;
  }
  async function waitForFolder(){
    for(let i=0;i<12;i++){
      const {data}=await db.from("bunny_course_folders").select("collection_id").match(key).single().throwOnError();
      if(data.collection_id&&uuid.test(data.collection_id))return data.collection_id as string;
      await new Promise(resolve=>setTimeout(resolve,400));
    }
    throw Error("Folder creation in progress");
  }
  const timestamp=new Date().toISOString();
  if(target.reservation){
    if(Date.now()-Date.parse(target.reservation)<60000)return waitForFolder();
    await db.from("bunny_course_folders").update({reserved_at:timestamp}).match(key)
      .eq("reserved_at",target.reservation).is("collection_id",null).select().single().throwOnError();
  }else {
    const {error}=await db.from("bunny_course_folders").insert({...key,reserved_at:timestamp});
    if(error?.code==="23505")return waitForFolder();
    if(error)throw error;
  }
  const {guid}=await api("collections",{name:target.name});
  if(!uuid.test(guid))throw Error("Invalid collection");
  await db.from("bunny_course_folders").update({collection_id:guid}).match(key)
    .eq("reserved_at",timestamp).select().single().throwOnError();
  return guid as string;
}
