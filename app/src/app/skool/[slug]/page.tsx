import {createAdminClient} from "@/lib/supabase-admin";
import {notFound,redirect} from "next/navigation";
import {requestCode,verifyCode} from "./actions";

export const dynamic="force-dynamic";
export const metadata={title:"Acceso anticipado · Comunidad",robots:{index:false,follow:false}};
const field={padding:"14px",borderRadius:10,border:"1px solid #535766",width:"100%",fontSize:18};
const button={...field,background:"#e2c06e",color:"#101010",cursor:"pointer",fontWeight:700};
const time=(iso:string)=>new Intl.DateTimeFormat("es-ES",{timeZone:"Europe/Madrid",dateStyle:"long",timeStyle:"short"}).format(new Date(iso));

export default async function Page({params,searchParams}:{params:Promise<{slug:string}>,searchParams:Promise<{estado?:string}>}) {
  const {slug}=await params;
  if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))notFound();
  const db=createAdminClient();
  const {data:p}=await db.from("course_openings").select("phase,ready,priority_at,general_at").eq("slug",slug).maybeSingle().throwOnError();
  if(!p)notFound();
  const now=Date.now(),started=now>=Date.parse(p.priority_at),ended=now>=Date.parse(p.general_at);
  if(ended&&p.phase==="general"&&p.ready)redirect("/cursos/"+slug+"?utm_source=skool&utm_medium=community&utm_campaign=lanzamiento-apertura-"+slug);
  const {data:course}=await db.from("cursos").select("titulo").eq("slug",slug).single();
  const {estado}=await searchParams;
  const checking=estado==="codigo"||estado==="invalido";
  return <main style={{maxWidth:580,padding:"64px 24px",margin:"auto",display:"grid",gap:22}}>
    <strong style={{color:"#e2c06e",letterSpacing:2}}>JORGE LORENZO · COMUNIDAD</strong>
    <h1 style={{lineHeight:1.15}}>{course?.titulo||"Acceso anticipado"}</h1>
    {!started?<p>El acceso anticipado para miembros de pago de Skool comienza el {time(p.priority_at)} (Madrid). Vuelve a este enlace a partir de esa hora.</p>:
    ended||!p.ready||p.phase!=="priority"?<p>La inscripción aún no está disponible. Vuelve a intentarlo en unos minutos.</p>:
    <form action={(checking?verifyCode:requestCode).bind(null,slug)} style={{display:"grid",gap:16}}>
      {checking?<><p>Si tu correo corresponde a un miembro de pago activo, recibirás un código de seis cifras. Revisa también el correo no deseado. Usa este navegador para introducirlo en los próximos 10 minutos.</p>
      {estado==="invalido"&&<p role="alert">No hemos podido verificar el código. Comprueba las cifras o solicita uno nuevo.</p>}
      <label htmlFor="code">Código de verificación</label><input id="code" name="code" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} style={field}/>
      <button style={button}>Ver programa y plazas</button><a href={"/skool/"+slug}>Cambiar correo o solicitar otro código tras un minuto</a></>:
      <><p>Usa el correo de tu membresía de pago de Skool. Solo lo utilizaremos para verificar tu acceso. No hace falta estar suscrito a la newsletter.</p>
      {estado==="email"&&<p role="alert">Revisa el correo introducido.</p>}{estado==="error"&&<p role="alert">Servicio temporalmente no disponible.</p>}
      <label htmlFor="email">Correo de Skool</label><input id="email" name="email" type="email" required autoComplete="email" maxLength={254} style={field}/>
      <button style={button}>Recibir mi código</button></>}
      <small>Hasta el {time(p.general_at)} (Madrid) o hasta agotar las plazas. La verificación no reserva plaza.</small>
    </form>}
  </main>;
}
