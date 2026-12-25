"use client";
import {useId,useState} from "react";

type Folder={guid:string;name:string};
type Props={
  folders:Folder[]; counts:Map<string,number>; selected:string; disabled:boolean;
  onSelect:(id:string)=>void; onCreate:()=>void; onRename:()=>void;
};
const prefix=/^CURSO\s*·\s*/i;
const labels:Record<string,string>={
  "PRUEBAS":"Pruebas",
  "COLABORACIONES · Entidades":"Colaboraciones · Entidades",
  "PENDIENTE DE CLASIFICAR":"Pendiente de clasificar"
};
function label(name:string){
  return Object.hasOwn(labels,name)?labels[name]:name.replace(prefix,"")||name;
}
function Icon({path}:{path:string}){
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}
const folderIcon="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18";
const gridIcon="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z";
export default function FolderPanel({folders,counts,selected,disabled,onSelect,onCreate,onRename}:Props){
  const [expanded,toggle]=useState(false);
  const panelId=useId();
  const sorted=[...folders].sort((a,b)=>label(a.name).localeCompare(label(b.name),"es",{numeric:true}));
  const courses=sorted.filter(f=>prefix.test(f.name));
  const others=sorted.filter(f=>!prefix.test(f.name));
  const current=folders.find(f=>f.guid===selected);
  const active=current?label(current.name):selected==="course"?"Vídeos del curso":selected==="*"?"Todos los vídeos":"Sin carpeta";
  const row=({guid,name}:Folder)=><button type="button" className="folderRow" key={guid} title={name}
    aria-pressed={selected===guid} onClick={()=>{onSelect(guid);toggle(false)}}>
    <Icon path={guid==="*"?gridIcon:folderIcon}/>
    <span>{label(name)}</span><span className="folderCount">{counts.get(guid)??0}</span>
  </button>;
  return <aside aria-label="Carpetas de vídeos" className="folders">
    <button className="folderToggle" type="button" aria-controls={panelId} aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      <Icon path={folderIcon}/><span><small>CARPETAS</small>{active}</span>
      <span className="folderCount">{counts.get(selected)??0}</span><Icon path={expanded?"m6 15 6-6 6 6":"m6 9 6 6 6-6"}/>
    </button>
    <div id={panelId} className="folderList" data-expanded={expanded}>
      {counts.has("course")&&row({guid:"course",name:"Vídeos del curso"})}
      {row({guid:"*",name:"Todos los vídeos"})}
      {!!courses.length&&<><h3>Cursos</h3>{courses.map(row)}</>}
      <h3>Carpetas</h3>
      {others.map(row)}
      {row({guid:"",name:"Sin carpeta"})}
      <div className="folderActions">
        <button type="button" className="link" disabled={disabled} onClick={onCreate}><Icon path="M12 5v14M5 12h14"/>Nueva carpeta</button>
        {current&&<button type="button" className="link" disabled={disabled} onClick={onRename}><Icon path="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4"/>Renombrar carpeta</button>}
      </div>
    </div>
  </aside>;
}
