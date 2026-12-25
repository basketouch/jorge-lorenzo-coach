"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import type {Catalog} from "@/lib/bunny-catalog";
import {saveFolder} from "./actions";
import BunnyUpload,{videoAction} from "./BunnyUpload";
import "./library.css";

const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export default function Library({data,course}:{data:Catalog;course?:{id:number;folder:string;name:string}}){
  const {videos,folders,live,library,hubDown,incomplete}=data;
  const [query,search]=useState("");
  const [folder,choose]=useState(course?"course":"*");
  const [filter,setFilter]=useState("all");
  const [open,expand]=useState("");
  const [target,setTarget]=useState("");
  const [upload,setUpload]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [pending,start]=useTransition();
  const router=useRouter();
  const refresh=()=>start(()=>router.refresh());
  const locked=busy||pending;
  const current=folders.find(f=>f.guid===folder);
  const name=(id:string)=>id?folders.find(f=>f.guid===id)?.name||"Carpeta desconocida":"Sin carpeta";
  const belongs=(v:Catalog["videos"][number])=>!!course&&
    ((!!course.folder&&v.folder===course.folder)||v.uses.some(u=>u.url==="/admin/cursos/"+course.id));
  const shown=videos.filter(v=>(folder==="*"||folder===v.folder||(folder==="course"&&belongs(v)))&&
    (filter==="all"||(filter==="none"?!v.uses.length:filter==="used"?v.uses.length:!v.ready))&&
    clean([v.title,v.id,name(v.folder),...v.uses.map(u=>u.label)].join(" ")).includes(clean(query.trim())));
  async function change(action:string,id="",previous="",value=""){
    if(action!=="move"){
      value=prompt(action==="create"?"Nombre de la nueva carpeta en Bunny":"Cambiar nombre en Bunny",previous)?.trim()||"";
      if(!value||value===previous)return;
      if(value.length>120||folders.some(f=>f.guid!==id&&clean(f.name)===clean(value)))return setMessage("Usa un nombre único de hasta 120 caracteres.");
      if(action==="rename"&&!confirm("¿Renombrar «"+previous+"» como «"+value+"» en Bunny?"))return;
    }
    setBusy(true);
    try{
      if(!await saveFolder(action,id,value,previous))throw Error();
      setMessage(action==="move"?"Vídeo movido a "+name(value):"Carpeta guardada en Bunny.");
      if(action==="move"){choose(value);setTarget("")}
    }catch{setMessage("No se pudo confirmar el cambio. Comprueba el catálogo antes de repetirlo.")}
    finally{refresh();setBusy(false)}
  }
  async function act(id:string,publish=false){
    if(publish&&!confirm("¿Publicar el vídeo en la página del análisis? El correo comercial seguirá sin enviarse."))return;
    setBusy(true);
    try{
      const result=await videoAction(publish?"publish":"status",{id});
      setMessage(result.ready?(publish?"Vídeo publicado.":"Vídeo listo."):"Bunny aún no confirma la reproducción.");
      refresh();
    }catch{setMessage("No se pudo completar la operación.")}
    finally{setBusy(false)}
  }
  return <section className="jlLib">
    <header><div><small>BUNNY STREAM · {videos.length} VÍDEOS</small><h1>Vídeos</h1></div>
      <button disabled={locked||upload} onClick={()=>{setMessage("");refresh()}}>{pending?"Consultando…":"Sincronizar"}</button>
      <button className="gold" disabled={locked} onClick={()=>setUpload(!upload)}>{upload?"Cerrar formulario":"+ Subir vídeo"}</button>
    </header>
    {course&&<div style={{marginTop:16}}>
      <strong>Carpeta de subida · {course.name}</strong>
      <p>{!course.folder&&"Se creará con la primera subida. "}Puedes explorar toda la biblioteca. Las subidas desde esta pestaña van a la carpeta del curso. Para vincular un vídeo, elígelo al editar la lección en Contenido.</p>
    </div>}
    {upload&&<BunnyUpload course={course} folders={folders} initialFolder={current?.guid} onBusy={busy=>{setBusy(busy);if(!busy&&course)refresh()}}/>}
    <p role="status">{message||"Última consulta · "+new Date(data.updated).toLocaleTimeString("es-ES",{timeZone:"Europe/Madrid"})+" Madrid"}</p>
    {(hubDown||incomplete)&&<p role="alert">Usos incompletos · No se pudo consultar todo {hubDown?"Hub":""} {incomplete?"el catálogo de la web":""}. Sincroniza antes de mover vídeos.</p>}
    <div className="shelf"><aside><small>CARPETAS</small>
      {course&&<button aria-pressed={folder==="course"} onClick={()=>{choose("course");expand("");search("");setFilter("all")}}>Vídeos del curso<span>{videos.filter(belongs).length}</span></button>}
      {[{guid:"*",name:"Todos los vídeos"},...folders,{guid:"",name:"Sin carpeta"}].map(f=><button key={f.guid} aria-pressed={folder===f.guid} onClick={()=>{choose(f.guid);expand("");search("");setFilter("all")}}>
        {f.name}<span>{videos.filter(v=>f.guid==="*"||v.folder===f.guid).length}</span></button>)}
      <button className="link" disabled={locked||upload} onClick={()=>change("create")}>+ Nueva carpeta</button>
      {current&&<button className="link" disabled={locked||upload} onClick={()=>change("rename",current.guid,current.name)}>Renombrar carpeta actual</button>}
    </aside>
    <div className="results">
      <div className="tools"><input type="search" aria-label="Buscar vídeo" placeholder="Buscar por vídeo, curso o uso…" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Filtrar vídeos" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">Todos los estados</option><option value="used">Con usos</option><option value="none">Sin usos detectados</option><option value="pending">Pendientes o fallidos</option>
      </select></div>
      <p>{shown.length} de {videos.length} vídeos · Selecciona un título para ver dónde se utiliza.</p>
      {!shown.length&&<p>{folder==="course"&&!query&&filter==="all"?"Todavía no hay vídeos en este curso. Sube el primero o consulta Todos los vídeos.":"Sin resultados para estos filtros."}</p>}
      {shown.map(v=><article key={v.id}>
        <button className="row" aria-expanded={open===v.id} onClick={()=>{expand(open===v.id?"":v.id);setTarget("")}}>
          <span><strong>{v.title}</strong><em>{name(v.folder)} · {Math.floor(v.seconds/60)}:{String(v.seconds%60).padStart(2,"0")} · {v.ready?"Listo":v.failed?"Error":"Pendiente"}</em></span>
          <b>{v.uses.length} {v.uses.length===1?"uso":"usos"} {open===v.id?"−":"+"}</b>
        </button>
        {open===v.id&&<div className="detail"><strong>Dónde se utiliza</strong>
          {v.uses.map(u=>u.url?<a key={u.url+u.label} href={u.url} target="_blank" rel="noreferrer">{u.label} ↗</a>:<span key={u.label}>{u.label}</span>)}
          {!v.uses.length&&<p>Sin usos detectados en las fuentes consultadas.</p>}
          <p>Incluye lecciones, vistas previas, páginas registradas, comunidad y vinculaciones de Hub y referencias por ID del proyecto Jorge Lorenzo. Los enlaces indirectos o externos pueden no aparecer.</p>
          <div className="tools">
            {v.ready&&<a href={"https://iframe.mediadelivery.net/embed/"+library+"/"+v.id+"?autoplay=false"} target="_blank" rel="noreferrer">Previsualizar ↗</a>}
            {v.ready&&<a href={"https://hub.basketouch.com/marketing/videos?video="+v.id} target="_blank" rel="noreferrer">Vincular en Hub y recibir prueba ↗</a>}
            <button onClick={async()=>{try{await navigator.clipboard.writeText(v.id);setMessage("ID copiado.")}catch{setMessage(v.id)}}}>Copiar ID</button>
            {v.check&&<button disabled={locked} onClick={()=>act(v.id)}>Comprobar procesado</button>}
            {v.campaign&&v.ready&&!v.check&&live!==v.id&&<button disabled={locked} onClick={()=>act(v.id,true)}>Publicar en la página del análisis</button>}
          </div>
          <div className="tools"><select aria-label="Carpeta de destino" value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Selecciona otra carpeta</option>{folders.filter(f=>f.guid!==v.folder).map(f=><option value={f.guid} key={f.guid}>{f.name}</option>)}</select>
            <button disabled={!target||locked||hubDown||incomplete||upload} onClick={()=>{if(confirm("¿Mover «"+v.title+"» de «"+name(v.folder)+"» a «"+name(target)+"» en Bunny? Usos detectados: "+v.uses.length+"."))void change("move",v.id,v.folder,target)}}>Mover vídeo</button></div>
        </div>}
      </article>)}
    </div></div>
  </section>;
}
