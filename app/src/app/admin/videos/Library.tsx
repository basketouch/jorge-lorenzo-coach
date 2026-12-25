"use client";
import {useState} from "react";
import {videoAction} from "./BunnyUpload";

type Video={title:string;video_id:string;purpose:string;ready_at:string|null;published_at:string|null;library_id:string};
export default function Library({videos,live}:{videos:Video[];live:string|null}) {
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function act(id:string,publish=false){
    if(publish&&!confirm("¿Mostrar este vídeo en la página pública del análisis? El correo comercial seguirá sin enviarse."))return;
    setBusy(true);
    try {
      const result=await videoAction(publish?"publish":"status",{id});
      if(result.ready) location.reload();
      else setMessage(result.failed?"Bunny no ha podido procesar el archivo.":"El vídeo aún no está listo. Procesado al "+result.progress+" %.");
    } catch(e) {setMessage(e instanceof Error?e.message:"Vuelve a intentarlo.")}
    finally {setBusy(false)}
  }
  return <div>
    <p role="status">{message}</p>
    {videos.map(v=>{
      const id=v.video_id, campaign=v.purpose==="scouting-example";
      return <article key={id} style={{borderBottom:"1px solid var(--borde)",paddingBlock:18}}>
        <strong>{v.title}</strong>
        <p style={{fontSize:13,marginBlock:6,color:"var(--texto-suave)"}}>{campaign?"Scouting · 3 de enero":v.purpose==="lesson"?"Lección":"Biblioteca"} · {id===live?"Publicado en el análisis":v.ready_at?"Listo":"Pendiente de verificar"}</p>
        <div style={{display:"flex",gap:18,flexWrap:"wrap",fontSize:14}}>
          {!v.ready_at?<button className="bu-link" disabled={busy} onClick={()=>act(id)}>Comprobar procesado</button>:<>
            <a className="bu-link" href={campaign?"/analisis/del-video-al-entrenamiento?preview=1&video="+id:`https://iframe.mediadelivery.net/embed/${v.library_id}/${id}?autoplay=false`} target="_blank" rel="noreferrer">Previsualizar</a>
            <button className="bu-link" onClick={async()=>{await navigator.clipboard.writeText(id);setMessage("Identificador de Bunny copiado.")}}>Copiar ID</button>
            {campaign&&id!==live&&<button className="bu-link" disabled={busy} onClick={()=>act(id,true)}>Publicar en la página del análisis</button>}
          </>}
        </div>
      </article>
    })}
  </div>;
}
