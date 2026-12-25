"use client";
import {createContext, useState, type ReactNode} from "react";
import {lessonVideos} from "./actions";

export const CourseContext=createContext<number|null>(null);
export function CourseProvider({id,children}:{id:number;children:ReactNode}){
  return <CourseContext.Provider value={id}>{children}</CourseContext.Provider>;
}

export function LessonPicker({choose,disabled}:{choose:(id:string)=>void;disabled:boolean}){
  const [items,setItems]=useState<Awaited<ReturnType<typeof lessonVideos>>>();
  const [query,search]=useState("");
  const [open,toggle]=useState(false);
  const [loading,load]=useState(false);
  const [error,warn]=useState(false);
  const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const results=items?.filter(v=>clean(v.title+" "+v.folder).includes(clean(query)));
  return <div>
    <button className="bu-link" type="button" disabled={disabled||loading} onClick={async()=>{
      if(open){toggle(false);return}
      load(true);warn(false);
      try{setItems(await lessonVideos());toggle(true)}catch{warn(true)}finally{load(false)}
    }}>{loading?"Consultando Bunny…":open?"Cerrar biblioteca":"Elegir un vídeo de la biblioteca"}</button>
    {error&&<p role="alert">No se pudo consultar la biblioteca. Inténtalo de nuevo.</p>}
    {open&&<div>
      <input type="search" aria-label="Buscar en Bunny" value={query} onChange={e=>search(e.target.value)} placeholder="Buscar por vídeo o carpeta"/>
      <div style={{maxHeight:280,overflowY:"auto"}}>
        {results?.map(v=><div key={v.id} style={{padding:10,borderBottom:"1px solid var(--borde)"}}>
          <button type="button" disabled={disabled} className="bu-link" onClick={()=>{choose(v.id);toggle(false)}}>{v.title}</button>
          <div style={{fontSize:13}}>{v.folder} · <a href={v.url} target="_blank" rel="noreferrer">Previsualizar ↗</a></div>
        </div>)}
        {!results?.length&&<p>No hay vídeos listos que coincidan.</p>}
      </div>
    </div>}
  </div>;
}
