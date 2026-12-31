"use client";
import {useState} from "react";

type Result={state:string;trial?:boolean;date?:string;url?:string};
export default function ScoutingCut({email,code}:{email:string;code:string}){
 const [result,set]=useState<Result>({state:"start"});
 const [copied,mark]=useState("");
 const [busy,wait]=useState(false);
 const {state,trial,date}=result;
 async function check(action:string){
   if(busy)return;
   wait(true);
   try{
     const response=await fetch("/api/scouting/cutsports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});
     const data=await response.json();
     if(data.state==="checkout"){window.location.assign(data.url);return}
     set(data);
   }catch{set({state:"retry"})}finally{wait(false)}
 }
 const day=date?new Date(date).toLocaleDateString("es-ES",{timeZone:"Europe/Madrid",dateStyle:"long"}):"";
 const copy:Record<string,string>={
   start:"Puedes decidirlo después de ver las grabaciones. Consultar tu ventaja no inicia la prueba ni genera ningún cobro.",
   renew:"Tu próxima renovación está prevista para el "+day+". Confirma para aplicar el 15 % una sola vez. Hoy no se cobrará nada.",
   buy:trial?"Dispones de 30 días de prueba. Empezarán al completar el alta en Paddle.":"Ya has tenido acceso. Puedes contratar el primer año con descuento sin otra prueba gratuita.",
   beta:"Tu licencia beta sigue activa. Conservas la ventaja para cuando termine y quieras contratar el plan anual.",
   renewed:"Descuento aplicado a tu próxima renovación del "+day+". No se ha realizado ningún cargo ahora.",
   used:"Tu ventaja ya está registrada. Consulta los detalles en tu cuenta de CutSports.",
   pending:"Código reservado. Todavía no se puede utilizar en Paddle. Puedes solicitar tu descuento por correo o volver más adelante.",
   review:"Necesitamos revisar tu licencia antes de aplicar el descuento. Escríbenos antes de contratar otro plan.",
   denied:"Comprueba tu sesión, el correo verificado y el acceso al curso completo.",
   retry:"No hemos podido confirmar el estado. Vuelve a consultar antes de realizar otra compra."
 };
 return <section id="cutsports" style={{border:"1px solid var(--borde)",borderRadius:14,padding:24,marginBottom:24,display:"grid",gap:14}}>
  <h2>CutSports Pro · 15 % de descuento</h2>
  <p>Plan individual anual opcional. El primer año cuesta 169,15 € en lugar de 199 €. Si ya tienes el plan, el descuento se aplica en la próxima renovación. Después se recupera la tarifa habitual.</p>
  <div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}>
   <strong style={{fontSize:13}}>Código personal · un solo uso</strong>
   <code style={{color:"var(--oro)",fontSize:16,overflowWrap:"anywhere",userSelect:"all"}}>{code}</code>
   <button type="button" className="btn-secondary" onClick={async()=>{
     try{await navigator.clipboard.writeText(code);mark("Copiado")}catch{mark("Selecciona el código para copiarlo")}
   }}>{copied||"Copiar código"}</button>
  </div>
  {state==="start"&&<p>Consulta primero si puedes utilizarlo. El código está reservado y aún no se ha comprobado en Paddle.</p>}
  {state==="buy"&&<p>Tu código está activo. Al continuar se aplicará automáticamente. Comprueba el descuento antes de confirmar y no compartas tu código.</p>}
  <p>Usaremos <strong>{email}</strong>. Si utilizas otro correo en CutSports, escríbenos antes de continuar.</p>
  <p role="status">{busy?"Consultando tu licencia…":copy[state]||copy.retry}</p>
  <div style={{display:"flex",gap:16,alignItems:"center",flexWrap:"wrap"}}>
    {!["used","renewed","beta","review","pending","denied"].includes(state)&&
     <button type="button" className="btn-primary" disabled={busy} onClick={()=>check(["buy","renew"].includes(state)?state:"inspect")}>
       {state==="renew"?"Aplicar el 15 % a mi próxima renovación":state==="buy"?"Continuar a Paddle":"Consultar mi descuento"}
     </button>}
    <a style={{color:"var(--oro)"}} href="mailto:info@jorgelorenzo.coach?subject=Scouting%20%C2%B7%20Descuento%20CutSports">Consultar con Jorge</a>
  </div>
 </section>;
}
