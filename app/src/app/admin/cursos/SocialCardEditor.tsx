"use client";
import {useEffect,useState} from "react";
import {limits,initial,type Settings} from "@/lib/social-settings";
import styles from "./SocialCardEditor.module.css";

type Config={linkTitle:string;settings:Settings;revision:string;hasPhoto:boolean;defaults:Record<keyof typeof limits,string>};
const labels={title:"Título",subtitle:"Subtítulo dorado",footer:"Pie de imagen",description:"Descripción del enlace",zoom:"Zoom",x:"Posición horizontal",y:"Posición vertical"};
async function request(url:string,options:RequestInit={}){
 const response=await fetch(url,{...options,redirect:"error",cache:"no-store"});
 if(!response.ok)throw Error(await response.json().catch(()=>"No se pudo procesar la tarjeta."));
 return response;
}
export default function SocialCardEditor({id}:{id:number}){
 const url="/admin/cursos/"+id+"/tarjeta";
 const [config,setConfig]=useState<Config>();
 const [settings,setSettings]=useState(initial);
 const [file,setFile]=useState<File>();
 const [remove,setRemove]=useState(false);
 const [preview,setPreview]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const dirty=!!config&&(settings!==config.settings||!!file||remove);
 useEffect(()=>{
   let active=true;
   request(url+"?config=1").then(r=>r.json()).then(data=>{
     if(active){setConfig(data);setSettings(data.settings)}
   }).catch(()=>setError("No se pudo cargar la tarjeta. Comprueba tu sesión y recarga la página."));
   return ()=>{active=false};
 },[url]);
 function form(reset=false){
   const data=new FormData();
   data.set("settings",JSON.stringify(settings));
   data.set("revision",config?.revision||"");
   if(file&&!reset)data.set("file",file);
   if(remove)data.set("remove","1");
   if(reset)data.set("reset","1");
   return data;
 }
 useEffect(()=>{
   if(!config)return;
   const ctrl=new AbortController();
   let src="";
   const timer=setTimeout(async()=>{
     try{
       const response=await request(url,{signal:ctrl.signal,...(dirty?{method:"POST",body:form()}:{})});
       const blob=await response.blob();
       if(ctrl.signal.aborted)return;
       src=URL.createObjectURL(blob);
       setPreview(src);
     }catch(e){if(!ctrl.signal.aborted)setError(String(e))}
   },dirty?500:0);
   return ()=>{clearTimeout(timer);ctrl.abort();if(src)URL.revokeObjectURL(src)};
   // eslint-disable-next-line react-hooks/exhaustive-deps
 },[config,settings,file,remove,url,dirty]);
 async function save(reset=false){
   if(!config||reset&&!confirm("¿Recuperar la tarjeta automática y borrar las personalizaciones de este curso?"))return;
   setBusy(true);setError("");setMessage("");
   try{
     const result=await (await request(url,{method:"PUT",body:form(reset)})).json();
     setConfig({...config,...result});setSettings(result.settings);setFile(undefined);setRemove(false);
     setMessage(reset?"Tarjeta automática restaurada.":"Tarjeta social guardada.");
   }catch(e){setError(String(e))}finally{setBusy(false)}
 }
 function change(patch:Partial<Settings>){
   setSettings({...settings,...patch});setMessage("");setError("");setPreview("");
 }
 if(!config)return <p role="status">{error||"Cargando tarjeta…"}</p>;
 return <section className={styles.card}>
   <p>Personaliza cómo se comparte el enlace de este curso. La página de venta y los correos se mantienen igual. Deja en blanco los campos que quieras generar automáticamente.</p>
   <div className={styles.grid}>
   <fieldset disabled={busy}>
     {(Object.keys(limits) as Array<keyof typeof limits>).map(k=><label key={k}>{labels[k]}
       <textarea maxLength={limits[k]} rows={k==="description"?3:1} value={settings[k]} placeholder={config.defaults[k]||"Automático"} onChange={e=>change({[k]:e.target.value})}/>
     </label>)}
     <label>Foto · JPG, PNG o WebP hasta 4 MB
       <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{
         const f=e.target.files?.[0];e.target.value="";
         if(!f)return;
         if(f.size>4194304){setError("Elige una imagen de hasta 4 MB.");return}
         setFile(f);setRemove(false);change({x:50,y:50,zoom:100});
       }}/>
     </label>
     {(file||config.hasPhoto&&!remove)&&<button type="button" onClick={()=>{setFile(undefined);setRemove(config.hasPhoto);change({x:50,y:50,zoom:100})}}>Usar foto automática</button>}
     {(["zoom","x","y"] as const).map(k=><label key={k}>{labels[k]} · {settings[k]} %
       <input type="range" min={k==="zoom"?100:0} max={k==="zoom"?250:100} value={settings[k]} onChange={e=>change({[k]:Number(e.target.value)})}/>
     </label>)}
   </fieldset>
   <div className={styles.view}>
     <small>VISTA PREVIA · 1200 × 630</small>
     <div className={styles.frame}>
       {/* eslint-disable-next-line @next/next/no-img-element */}
       {preview?<img src={preview} alt="Tarjeta social del curso"/>:error?"Vista previa pendiente":"Generando imagen…"}
     </div>
     <strong>{settings.title.trim()||config.linkTitle}</strong>
     <p>{settings.description.trim()||config.defaults.description}</p>
     <button type="button" disabled={busy||!dirty||!preview} onClick={()=>save()}>Guardar tarjeta</button>
     <button type="button" disabled={busy||(!config.revision&&!dirty)} onClick={()=>save(true)}>Restablecer automática</button>
     <p role="status">{error||message||(busy?"Guardando…":dirty?"Cambios sin guardar":config.revision?"Personalizada":"Automática")}</p>
   </div>
   </div>
 </section>;
}
