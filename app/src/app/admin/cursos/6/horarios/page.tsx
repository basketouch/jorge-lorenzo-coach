import { requireAdmin } from "@/lib/admin-guard";
import { fechas, opciones, tramo, preferencias, seleccion, resumen } from "@/lib/scouting-horas";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { correoCoach, parrafo, boton } from "@/lib/email-shell";
import { sendEmail } from "@/lib/send-email";
import { redirect } from "next/navigation";

const ruta="/admin/cursos/6/horarios";
async function inscritos(){
  const {admin}=await requireAdmin();
  const purchases=await admin.from("compras").select("user_id").eq("curso_id",6).throwOnError();
  const ids=[...new Set((purchases.data??[]).map(row=>String(row.user_id)))];
  return {admin,ids};
}

async function confirmar(form:FormData){
  "use server";
  const {admin,ids}=await inscritos();
  const horas=opciones.map((_,i)=>Number(form.get("h"+i)));
  if(!horas.every((h,i)=>opciones[i].includes(h)) || form.get("ok")!=="on") return;
  const {error}=await admin.from("scouting_horario").insert({curso_id:6,horas});
  if(error) {
    await admin.from("course_schedule_notices").upsert({event_key:"scouting-2027-failed"},{onConflict:"event_key",ignoreDuplicates:true});
    redirect(ruta+"?error=1");
  }
  await avisar(admin,ids,horas);
  redirect(ruta);
}

async function avisar(admin:Awaited<ReturnType<typeof requireAdmin>>["admin"],ids:string[],horas:number[]){
  const check=await admin.rpc("scouting_classes_ready");
  if(check.error || check.data!==true) redirect(ruta+"?error=1");
  const sent=await admin.from("scouting_avisos").select("user_id").throwOnError();
  const done=new Set(sent.data?.map(row=>row.user_id));
  const html=correoCoach({
    title:"Horarios confirmados · Scouting de baloncesto",
    motivo:"Recibes este mensaje por tu inscripción en Scouting de baloncesto.",
    bodyHtml:parrafo("Hola, ya tenemos los horarios de enero de 2027. Todas las horas corresponden a Madrid.")+
      resumen(horas).map(line=>parrafo(line)).join("")+
      parrafo("Si no puedes asistir, tendrás la grabación en el aula. Nos vemos pronto.")+
      boton("https://www.jorgelorenzo.coach/ver/"+SCOUTING_SLUG,"Entrar al aula")
  });
  for(const id of ids){
    if(done.has(id)) continue;
    try{
      const {data}=await admin.auth.admin.getUserById(id);
      if(!data.user?.email) continue;
      await sendEmail({to:data.user.email,tipo:"email_admin",subject:"Scouting de baloncesto · Horarios confirmados",html,idempotencyKey:"scouting-2027-horarios-"+id});
      await admin.from("scouting_avisos").insert({user_id:id}).throwOnError();
    }catch{console.error("Aviso de horario de Scouting pendiente de revisión");}
    await new Promise(resolve=>setTimeout(resolve,550));
  }
}

async function reintentar(){
  "use server";
  const {admin,ids}=await inscritos();
  const {data}=await admin.from("scouting_horario").select("horas").eq("curso_id",6).single();
  if(data) await avisar(admin,ids,data.horas);
  redirect(ruta);
}

export default async function Horarios({searchParams}:{searchParams:Promise<{error?:string}>}){
  const {admin,ids}=await inscritos();
  const {data}=await admin.from("scouting_disponibilidad").select("user_id,horas").throwOnError();
  const votos:number[][]=(data??[]).filter(v=>ids.includes(v.user_id)).map(v=>v.horas);
  const {data:final}=await admin.from("scouting_horario").select("horas").eq("curso_id",6).maybeSingle().throwOnError();
  const sent=await admin.from("scouting_avisos").select("user_id").throwOnError();
  const total=sent.data?.filter(s=>ids.includes(s.user_id)).length??0;
  return <section style={{maxWidth:1000,margin:"32px auto",lineHeight:1.6}}>
    <a href="/admin/cursos/6">← Volver al curso</a>
    <h1>Preferencias de horario · Scouting</h1>
    <p>{votos.length} de {ids.length} compradores han respondido. Sin respuesta: {ids.length-votos.length}. Se excluyen las pruebas y los permisos sin compra.</p>
    <p>Hora de Madrid · Consulta hasta el 9 de enero de 2027 incluido. Resultados orientativos. Tú eliges cada horario.</p>
    {(await searchParams).error && <p role="alert">No se han enviado avisos en este intento. Revisa los horarios y los directos del aula antes de reintentar.</p>}
    <h2>Preferencias para los tres directos</h2>
    {preferencias.map(f=><p key={f.id}>{f.etiqueta} · <strong>{votos.filter(v=>seleccion(v)===f.id).length}</strong></p>)}
    {final ? <>
      <h2>Horarios confirmados</h2>
      {resumen(final.horas).map(line=><p key={line}>{line}</p>)}
      <p>{total} de {ids.length} avisos enviados.</p>
      {total<ids.length && <form action={reintentar}><button className="btn-primary">Enviar solo a pendientes</button></form>}
    </> : <form action={confirmar}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,245px),1fr))",gap:14,margin:"22px 0"}}>
      {fechas.map((fecha,i)=>{

        return <fieldset key={fecha} style={{padding:14,border:"1px solid var(--borde)",borderRadius:10}}>
          <legend>{fecha}</legend>
          {opciones[i].map(h=><label key={h} style={{display:"block",padding:"8px 0",color:"inherit"}}>
            <input type="radio" name={"h"+i} required value={h}/> {tramo(h)}
          </label>)}

        </fieldset>;
      })}
      </div>
      <p>La confirmación es definitiva. Cierra la consulta, programa y verifica los tres directos de 120 minutos con entrada 15 minutos antes, publica los horarios y avisa por correo a los compradores.</p>
      <label style={{display:"block",margin:"18px 0"}}><input type="checkbox" required name="ok"/> Confirmo las tres franjas y el envío a {ids.length} compradores.</label>
      <button className="btn-primary">Confirmar horarios, programar y avisar</button>
    </form>}
  </section>;
}
