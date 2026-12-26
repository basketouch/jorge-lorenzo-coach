"use client";
import {useState} from "react";
import {videoAction} from "./videoAction";
import "./hub-picker.css";

type Item={preset?:{email:string;url:string;replace:boolean;saved:boolean;locked:boolean;analysis:boolean};id:string;name:string;project:string;language?:string;editable?:boolean;status:string};
export type Choice={growth:string;email:string;replace:boolean;url:string};
export function validChoice(c:Choice){
  return !!(c.growth||c.email)&&(!c.replace||/^https:\/\/\S+$/.test(c.url));
}
export function confirmChoice(c:Choice){
  return !c.replace||confirm("¿Actualizar el enlace del botón del borrador seleccionado con destino a "+c.url+" cuando el vídeo esté listo? El cambio se guarda aunque cierres esta página.");
}

export default function HubPicker({video,choice,onChange,disabled=false}:{
  video?:string;choice?:Choice;onChange?:(c?:Choice)=>void;disabled?:boolean
}){
  const [local,set]=useState<Choice>();
  const c=onChange?choice:local;
  const change=onChange||set;
  const [items,load]=useState<{campaigns:Item[];emails:Item[]}>();
  const [status,show]=useState("");
  const [busy,lock]=useState(false);
  const [request,save]=useState("");
  const [queued,done]=useState(false);
  const [search,find]=useState("");
  async function open(){
    if(c){change(undefined);show("");find("");return}
    lock(true);show("");load(undefined);
    change({growth:"",email:"",replace:false,url:""});
    try{
      const [options,history]=await Promise.all([videoAction("destinations",{}),video?videoAction("history",{id:video}):null]);
      load(options);
      if(history?.latest){
        const {state,created_at}=history.latest;
        show("Última solicitud · "+new Date(created_at).toLocaleString("es-ES")+" · "+
          (state==="linked"?"Vinculada y prueba solicitada":state==="review"?"Revisa el vídeo y el destino":"Pendiente de procesar"));
      }
      save(crypto.randomUUID());
    }catch(e){change(undefined);show(e instanceof Error?e.message:"Hub no disponible.")}
    finally{lock(false)}
  }
  async function link(){
    if(!video||!c||!validChoice(c)||!confirmChoice(c))return;
    lock(true);
    try{
      await videoAction("link",{id:video,hub:{...c,request}});
      done(true);show("Solicitud guardada. Hub comprobará el vídeo y enviará la prueba privada automáticamente.");
    }catch(e){show(e instanceof Error?e.message:"No se pudo guardar la solicitud.")}
    finally{lock(false)}
  }
  const key=(e:Item)=>e.id+":"+e.language;
  const preset=items?.campaigns.find(i=>i.id===c?.growth)?.preset;
  function pick(growth:string){
    const settings=items?.campaigns.find(i=>i.id===growth)?.preset;
    change({growth,email:settings?.email||"",url:settings?.url||"",replace:!!settings?.replace});
  }
  function pickEmail(email:string){
    if(!c)return;
    const same=!!email&&preset?.email===email;
    change({...c,email,replace:same&&!!preset?.replace,url:same?preset.url:""});
  }
  const draft=items?.emails.find(e=>key(e)===c?.email);
  const match=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const matches=(e:Item)=>match(e.name+" "+e.project).includes(match(search.trim()));
  return <section className="coach-hub">
    <button type="button" aria-expanded={!!c} disabled={disabled||busy} onClick={()=>{if(queued){done(false);change(undefined);show("");find("")}else void open()}}>
      {busy?"Consultando Hub…":queued?"Cerrar":c?(video?"Cancelar":"Quitar vinculación de esta subida"):video?"Vincular con Hub y recibir prueba":"+ Vincular con Hub · opcional"}
    </button>
    {status&&<p role="status">{status}</p>}
    {items&&c&&!queued&&<fieldset disabled={disabled||busy}>
      <legend>Vinculación con Hub</legend>
      <label>Buscar por título o proyecto<input type="search" value={search} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault()}} onChange={e=>find(e.target.value)} placeholder="Buscar campañas y correos"/></label>
      <label>Campaña<select value={c.growth} onChange={e=>pick(e.target.value)}>
        <option value="">Sin campaña</option>
        {items.campaigns.filter(i=>matches(i)||i.id===c.growth).map(i=><option key={i.id} value={i.id}>{i.name} · {i.project}</option>)}
      </select></label>
      <label>Correo e idioma<select value={c.email} onChange={e=>pickEmail(e.target.value)}>
        <option value="">Sin correo · Solo vídeo</option>
        {items.emails.filter(i=>matches(i)||key(i)===c.email).map(i=><option key={key(i)} value={key(i)}>{i.name} · {i.language?.toUpperCase()} · {i.project} · {i.status}</option>)}
      </select></label>
      {preset&&<p>{preset.locked?"El borrador ya no admite cambios. Revisa la selección antes de continuar.":preset.saved?"Ajustes de campaña cargados.":"Sin correo predefinido. Puedes guardar los ajustes en Hub · Marketing · Vídeos."}</p>}
      {preset?.analysis&&c.email===preset.email&&c.replace&&c.url===preset.url&&!video&&<p>Scouting · Correo del 3 de enero. El enlace se actualizará al terminar el procesado. La publicación requiere tu aprobación.</p>}
      {draft?.editable&&<label className="coach-check"><input type="checkbox" checked={c.replace} onChange={e=>change({...c,replace:e.target.checked})}/>Actualizar el botón de este borrador en el idioma elegido</label>}
      {!c.replace&&c.url&&<p>Página de destino · {c.url} · El botón se conserva.</p>}
      {c.replace&&c.url.includes("VIDEO_ID")&&<p>VIDEO_ID se sustituirá por el identificador de Bunny.</p>}
      {c.replace&&<label>Página pública del vídeo<input type="text" inputMode="url" placeholder="https://…" value={c.url} onChange={e=>change({...c,url:e.target.value.trim()})}/></label>}
      <p>{!c.email&&!c.growth?"Elige una campaña, un correo o ambos. ":""}Hub comprueba los vídeos cada 5 minutos. Recibirás una prueba privada cuando esté listo. No se publica ni se envía a la audiencia.</p>
      {video&&<button type="button" disabled={!validChoice(c)} onClick={link}>Vincular y enviarme la prueba</button>}
    </fieldset>}
  </section>;
}
