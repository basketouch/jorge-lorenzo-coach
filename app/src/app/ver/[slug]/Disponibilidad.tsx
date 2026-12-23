import Franjas from "./Franjas";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import { cierre, leerRespuesta, resumen } from "@/lib/scouting-horas";
import { SCOUTING_SLUG } from "@/lib/scouting-payment-links";
import { redirect } from "next/navigation";

async function guardar(data:FormData) {
  "use server";
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user) redirect("/login");
  const admin=createAdminClient();
  const back="/ver/"+SCOUTING_SLUG+"?horario=";
  const {data:paid,error}=await admin.from("compras").select("id").eq("curso_id",6).eq("user_id",user.id).limit(1);
  if(error) redirect(back+"error");
  if(!paid?.length){
    const {data:grants}=await admin.from("accesos_modulo").select("modulo_id").eq("user_id",user.id).in("modulo_id",[63,64,65]);
    if(new Set(grants?.map(g=>g.modulo_id)).size!==3) redirect("/cuenta");
  }
  const horas=leerRespuesta(data);
  if(!horas) redirect(back+"revisar#horarios");
  const result=await admin.from("scouting_horario").select("horas").eq("curso_id",6).maybeSingle();
  if(result.error) redirect(back+"error");
  if(result.data || Date.now()>=cierre) redirect(back+"cerrado");
  const saved=await admin.from("scouting_disponibilidad").upsert({user_id:user.id,horas,updated_at:new Date().toISOString()});
  redirect(back+(saved.error?"error":"guardado")+"#horarios");
}

export default async function Disponibilidad({notice,now}:{notice?:string;now:number}){
  const admin=createAdminClient();
  const {data:{user}}=await (await createClient()).auth.getUser();
  if(!user) return null;
  const {data:final,error}=await admin.from("scouting_horario").select("horas").eq("curso_id",6).maybeSingle();
  if(error) return <p>Horario temporalmente no disponible.</p>;
  if(final) return <section style={{marginBottom:24}}><h2>Horario confirmado · Madrid</h2>{resumen(final.horas).map(line=><p key={line}>{line}</p>)}</section>;
  if(now>=cierre) return now<Date.parse("2027-01-25T00:00:00+01:00") ? <p style={{marginBottom:22}}>Consulta cerrada. Publicaremos aquí los horarios definitivos.</p> : null;
  const {data:vote,error:failed}=await admin.from("scouting_disponibilidad").select("horas").eq("user_id",user.id).maybeSingle();
  if(failed) return <p>No se pudo consultar tu preferencia.</p>;
  return <details id="horarios" open={!vote || notice==="revisar" || notice==="error"} style={{scrollMarginTop:100,background:"var(--card)",border:"1px solid var(--borde)",borderRadius:12,padding:20,marginBottom:26}}>
    <summary style={{cursor:"pointer",color:"var(--oro)",fontWeight:700}}>¿Qué horarios prefieres?{vote && " · Preferencia guardada · Cambiar"}</summary>
    <p style={{margin:"14px 0"}}>Tu elección se aplica a los tres directos. Tendré en cuenta las respuestas al fijar los horarios. Puedes cambiar tu preferencia hasta el 9 de enero incluido.</p>
    <form action={guardar}>
      <Franjas initial={vote?.horas} />
      {notice==="revisar" && <p role="alert">Elige una franja o «Sin preferencia».</p>}
      {notice==="error" && <p role="alert">No se ha podido guardar. Inténtalo otra vez.</p>}
    </form>
  </details>;
}
