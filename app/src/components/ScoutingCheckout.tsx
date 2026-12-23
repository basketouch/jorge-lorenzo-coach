"use client";
import {useEffect,useRef,useState} from "react";
type Quote={estado:string;precio?:number;tramo?:string;aforo?:number;pagadas?:number;pendientes?:number};
const format=(n:number)=>new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(n/100);
export default function ScoutingCheckout({initialQuote,initialEmail="",label}:{initialQuote:Quote;initialEmail?:string;label:string}) {
  const [quote,setQuote]=useState(initialQuote);
  const [email,setEmail]=useState(initialEmail);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const requestId=useRef<string>("");
  useEffect(()=>{
    try {const saved=sessionStorage.getItem("scouting-checkout-request");if(saved) requestId.current=saved;}catch{}
  },[]);
  async function refresh() {
    setBusy(true);setError("");
    try {const res=await fetch("/api/checkout/scouting",{cache:"no-store"});if(!res.ok) throw Error();const next=await res.json() as typeof quote; setQuote(next); if(next.estado!==quote.estado || (next.estado==="disponible" && quote.estado==="disponible" && next.precio!==quote.precio)) window.location.reload();}
    catch {setError("No se pudo consultar la disponibilidad. Inténtalo más tarde.");}finally{setBusy(false);}
  }
  async function reserve(e:React.FormEvent) {
    e.preventDefault();if(busy||quote.estado!=="disponible"||!quote.precio)return;
    setBusy(true);setError("");
    try {
      if(!requestId.current){requestId.current=crypto.randomUUID();try{sessionStorage.setItem("scouting-checkout-request",requestId.current);}catch{}}
      const res=await fetch("/api/checkout/scouting",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestId:requestId.current,email,expectedPrice:quote.precio})});
      const data=await res.json();
      if(!res.ok||!data.url) {
        // Preserve the request for ambiguous server failures; explicit 4xx responses can begin a fresh attempt.
        if(res.status>=400&&res.status<500){requestId.current="";try{sessionStorage.removeItem("scouting-checkout-request");}catch{}}
        setError(data.error||"No se pudo reservar.");return;
      }
      window.location.assign(data.url);
    } catch {setError("No se pudo conectar. Inténtalo de nuevo con el mismo correo.");}finally{setBusy(false);}
  }
  return <div style={{display:"grid",gap:12,marginBottom:20}}>
    {quote.estado==="disponible"&&quote.precio ? <>
      <div><p style={{fontSize:12,color:"var(--oro)",fontWeight:700}}>{quote.tramo==="preventa"?"PREVENTA":"VENTA ORDINARIA"}</p><p style={{fontSize:30,fontWeight:800}}>{format(quote.precio)}</p><p style={{fontSize:12,color:"var(--texto-suave)"}}>Pago único · {quote.pagadas??0} de {quote.aforo??30} plazas confirmadas</p></div>
      <form onSubmit={reserve} style={{display:"grid",gap:10}}>
        <label style={{fontSize:13,color:"var(--texto-suave)"}}>Correo para acceder al curso
          <input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} style={{display:"block",width:"100%",padding:"10px 12px",marginTop:5,border:"1px solid var(--borde)",borderRadius:5,background:"var(--negro)",color:"var(--texto)"}}/>
        </label>
        <button type="submit" disabled={busy} className="btn-primary" style={{padding:"12px",fontSize:13,width:"100%"}}>{busy?"Comprobando…":label+" — "+format(quote.precio)}</button>
      </form>
    </> : <div style={{padding:14,border:"1px solid var(--borde)",borderRadius:6}}>
      <strong>{quote.estado==="agotado"?"Plazas agotadas":quote.estado==="espera"?"Plazas temporalmente reservadas":"Inscripciones cerradas"}</strong>
      {quote.estado==="espera"&&<p style={{fontSize:13,color:"var(--texto-suave)"}}>Vuelve a consultar en unos minutos. Las reservas no completadas pueden liberarse.</p>}
    </div>}
    {error&&<p role="alert" style={{color:"#e57373",fontSize:13}}>{error}</p>}
    <button type="button" disabled={busy} onClick={refresh} style={{background:"none",border:"none",color:"var(--oro)",fontSize:12,cursor:"pointer"}}>Actualizar disponibilidad</button>
  </div>;
}
