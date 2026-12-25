"use client";
import {CourseContext,LessonPicker} from "./CourseContext";
import {useContext,useEffect,useRef,useState} from "react";
import type {Upload} from "tus-js-client";

import HubPicker,{type Choice,validChoice,confirmChoice} from "./HubPicker";
import {videoAction} from "./videoAction";
export {videoAction} from "./videoAction";

export default function BunnyUpload({lessonTitle,onReady,onBusy,folders=[],initialFolder="",course}:{
  course?:{id:number;name:string};
  folders?:{guid:string;name:string}[]; initialFolder?:string;
  lessonTitle?:string; onReady?:(id:string)=>void; onBusy?:(busy:boolean)=>void
}) {
  const contextId=useContext(CourseContext);
  const courseId=course?.id??contextId;
  const [collectionId,setFolder]=useState(initialFolder);
  const [hub,selectHub]=useState<Choice>();
  const [file,setFile]=useState<File|null>(null);
  const [title,setTitle]=useState("");
  const [purpose,setPurpose]=useState(onReady?"lesson":"library");
  const [stage,setStage]=useState<"idle"|"starting"|"upload"|"paused"|"processing"|"ready"|"failed">("idle");
  const [progress,setProgress]=useState(0);
  const [id,setId]=useState("");
  const [notice,setNotice]=useState("");
  const transfer=useRef<Upload|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    return ()=>{alive.current=false;if(timer.current) clearTimeout(timer.current);void transfer.current?.abort()};
  },[]);
  const busy=!["idle","failed","ready"].includes(stage);
  const campaign=purpose==="scouting-example";
  async function poll(video:string) {
    try {
      const result=await videoAction("status",{id:video});
      if(!alive.current) return;
      if(result.ready){
        setStage("ready");setNotice("");onReady?.(video);onBusy?.(false);return;
      }
      if(result.failed){setStage("failed");onBusy?.(false);setNotice("Bunny no pudo procesarlo. Comprueba el archivo.");return}
      setNotice(result.progress >= 100 ? "Transferencia completa. Esperando a que Bunny confirme la reproducción. No vuelvas a subir el archivo." : "Procesando en Bunny · "+(result.progress||0)+" %");
    } catch {setNotice("Esperando respuesta de Bunny. Volveremos a comprobarlo automáticamente.")}
    if(alive.current) timer.current=setTimeout(()=>void poll(video),8000);
  }
  async function start(){
    if(!file || !title.trim() || busy) return;
    if(hub&&(!validChoice(hub)||!confirmChoice(hub)))return;
    if(campaign && !confirm("¿Vincular este vídeo al correo del 3 de enero y recibir una prueba privada cuando esté listo?")) return;
    setStage("starting");setNotice("");setProgress(0);setId("");onBusy?.(true);
    try {
      const {Upload}=await import("tus-js-client");
      const data=await videoAction("create",{purpose,title:title.trim(),...(hub?{hub:{...hub,request:crypto.randomUUID()}}:{}),...(courseId?{courseId:String(courseId)}:{collectionId})});
      if(!alive.current)return;
      setId(data.id);
      const upload=new Upload(file,{
        endpoint:"https://video.bunnycdn.com/tusupload",headers:data.headers,
        metadata:{filetype:file.type||"video/mp4",title:title.trim()},
        chunkSize:32*1024*1024,retryDelays:[0,2000,5000,10000,30000],storeFingerprintForResuming:false,
        onProgress:(sent,total)=>setProgress(Math.floor(100*sent/total)),
        onError:()=>{setNotice("Subida interrumpida. Reanuda sin cerrar la página.");setStage("paused")},
        onSuccess:()=>{setStage("processing");setNotice("Comprobando el vídeo…");void poll(data.id)}
      });
      transfer.current=upload;
      setStage("upload");upload.start();
    } catch(e) {setNotice(e instanceof Error?e.message:"Comprueba tu sesión y vuelve a intentarlo.");setStage("failed");onBusy?.(false)}
  }
  return <section className="bu-panel" style={{padding:16,border:"1px solid var(--borde)",borderRadius:12,marginBlock:12,display:"grid",gap:12}}>
    {courseId&&<p>Destino en Bunny · <strong>{course?.name||"Carpeta de este curso"}</strong></p>}
    {onReady&&courseId&&!hub&&stage!=="ready"&&<LessonPicker disabled={busy} choose={video=>{
      setId(video);setStage("ready");setNotice("");onReady(video);
    }}/>}
    {!courseId&&!!folders.length&&<label>Carpeta en Bunny<select disabled={busy||stage==="ready"} value={collectionId} onChange={e=>setFolder(e.target.value)}>
      <option value="">Sin carpeta</option>{folders.map(f=><option key={f.guid} value={f.guid}>{f.name}</option>)}
    </select></label>}
    {!onReady&&!courseId&&!hub&&<label>Destino
      <select value={purpose} disabled={busy||stage==="ready"} onChange={e=>{setPurpose(e.target.value);setTitle(e.target.value==="scouting-example"?"Del vídeo al entrenamiento":(file?.name.replace(/\.[^.]+$/,"")||"").slice(0,150))}}>
        <option value="library">Biblioteca de vídeos</option>
        <option value="scouting-example">Scouting · Del vídeo al entrenamiento · 3 de enero</option>
      </select>
    </label>}
    {campaign&&<p>Al terminar el procesado, Hub actualizará el borrador y te enviará una prueba privada. La publicación y el envío comercial requieren tu aprobación.</p>}
    {stage!=="ready"&&<>
      {!campaign&&<HubPicker choice={hub} onChange={selectHub} disabled={busy}/>}
      <label>Archivo de vídeo
        <input type="file" accept="video/*,.mov,.mkv,.m4v" disabled={busy} onChange={e=>{
          const f=e.target.files?.[0]??null;
          setFile(f);setNotice("");setStage("idle");
          if(f&&!campaign)setTitle((lessonTitle?.trim()||f.name.replace(/\.[^.]+$/,"")).slice(0,150));
        }}/>
      </label>
      {file&&<label>Título en Bunny<input value={title} disabled={busy} maxLength={150} onChange={e=>setTitle(e.target.value)}/></label>}
      {!busy&&<button type="button" className="btn-primary" style={{justifySelf:"start"}} disabled={!file?.size||!title.trim()||!!hub&&!validChoice(hub)} onClick={start}>
        {campaign||hub?"Subir a Bunny y preparar prueba":"Subir vídeo a Bunny"}</button>}
      {stage==="starting"&&<p>Preparando la subida…</p>}
      {(stage==="upload"||stage==="paused")&&<>
        <progress value={progress} max={100} style={{width:"100%",accentColor:"var(--oro)"}}/>
        <span>{progress} % · Mantén abierta esta pestaña.</span>
        <button type="button" className="bu-link" onClick={async()=>{
          if(stage==="upload"){await transfer.current?.abort();setStage("paused")}
          else {setStage("upload");setNotice("");transfer.current?.start()}
        }}>{stage==="upload"?"Pausar":"Reanudar"}</button>
      </>}
    </>}
    {notice&&<div role="status">{notice}</div>}
    {stage==="paused"&&<button type="button" className="bu-link" onClick={async()=>{
      if(!confirm("¿Dejar de seguir esta subida? El archivo que ya esté en Bunny no se borrará. Si terminó la transferencia, la prueba solicitada seguirá su curso."))return;
      if(timer.current) clearTimeout(timer.current);
      await transfer.current?.abort();
      setStage("idle");setNotice("");onBusy?.(false);
    }}>Dejar de seguir la subida</button>}
    {stage==="ready"&&<>
      <strong>{onReady?"Vídeo vinculado al formulario. Guarda la lección para aplicar el cambio.":"Vídeo listo para revisar"}</strong>
      <iframe title="Revisar el vídeo" style={{border:0,width:"100%",maxWidth:660,aspectRatio:"16 / 9"}} allowFullScreen
        src={`https://iframe.mediadelivery.net/embed/${process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID}/${id}?autoplay=false`}/>
      {hub?<p role="status">Solicitud guardada. Hub enviará la prueba privada automáticamente.</p>:!campaign&&<HubPicker video={id}/>}
      {campaign&&<a className="bu-link" href={"/analisis/del-video-al-entrenamiento?preview=1&video="+id} target="_blank" rel="noreferrer">Vista privada de la campaña</a>}
      {onReady&&courseId&&<button type="button" className="bu-link" onClick={()=>{setStage("idle");selectHub(undefined);setFile(null);setTitle("");setId("")}}>Elegir otro vídeo</button>}
      {!onReady&&<button className="bu-link" type="button" onClick={()=>location.reload()}>Volver a la biblioteca para gestionar el vídeo</button>}
    </>}
    <style>{`.bu-panel label{display:grid;gap:6px;min-width:0;font-size:14px}.bu-panel input,.bu-panel select{width:100%;min-width:0;background:var(--negro);color:var(--texto);border:1px solid var(--borde);border-radius:8px;padding:10px;font:inherit}.bu-panel button:disabled{opacity:.5}.bu-link{background:none;border:0;text-align:left;cursor:pointer;color:var(--oro);font:inherit;text-decoration:underline;text-underline-offset:4px}`}</style>
  </section>;
}
