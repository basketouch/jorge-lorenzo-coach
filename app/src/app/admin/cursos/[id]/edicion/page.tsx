import { requireAdmin } from "@/lib/admin-guard";
import { agendaCurso, configuracion, programa, type Config } from "@/lib/edicion-directos";
import { validarCambio } from "@/lib/asistencia-curso";
import { seguimiento } from "@/lib/scouting-seguimiento";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import PanelAsistencia from "../../PanelAsistencia";

const url=(id:number)=>`/admin/cursos/${id}/edicion`;

async function guardar(id:number, form:FormData) {
  "use server";
  const {admin}=await requireAdmin();
  if ([2,6].includes(id)) notFound();
  const config:Config={curso_id:id,nombre:String(form.get("nombre")??"").trim(),
    lecciones:form.getAll("sesion").map(Number),directo:Number(form.get("directo")),
    grabacion:Number(form.get("grabacion")),certificado:form.has("certificado")};
  let valida=false;
  try {
    const e=await programa(admin,id,config);
    valida=!!e && config.nombre.length>=2 && config.nombre.length<=72 && config.lecciones.length<=100;
  } catch { valida=false; }
  if(!valida) redirect(url(id)+"?estado=error");
  const {error}=await admin.from("curso_ediciones").upsert(config);
  revalidatePath(url(id));
  redirect(url(id)+(error?"?estado=error":"?estado=ok"));
}

async function inscritos(id:number) {
  const {admin}=await requireAdmin();
  const edicion=await programa(admin,id);
  if(!edicion) notFound();
  const {data}=await admin.from("compras").select("user_id").eq("curso_id",id).throwOnError();
  return {admin,edicion,ids:[...new Set(data.map(r=>String(r.user_id)))]};
}

async function cambiar(id:number, form:FormData) {
  "use server";
  const {admin,ids,edicion}=await inscritos(id);
  const cambio=validarCambio(edicion,ids,form);
  if(!cambio) return;
  const {accion,...campos}=cambio;
  const fila={...campos,curso_id:id};
  const tabla=admin.from("curso_asistencia");
  await (accion==="marcar"?tabla.upsert(fila):tabla.delete().match(fila)).throwOnError();
  revalidatePath(url(id));
}

async function actualizar(id:number) {
  "use server";
  const {admin,ids,edicion}=await inscritos(id);
  if(ids.length) await seguimiento(admin,ids,true,edicion);
  revalidatePath(url(id));
}

async function Lista({id}:{id:number}) {
  const {admin,edicion,ids}=await inscritos(id);
  const {data}=ids.length ? await admin.from("usuarios").select("id,nombre,apellido,email").in("id",ids).order("nombre").throwOnError():{data:[]};
  const control=ids.length?await seguimiento(admin,ids,false,edicion):null;
  const filas=data.map(a=>({...a,nombreCompleto:[a.nombre,a.apellido].filter(Boolean).join(" ")||a.email,
    sesiones:edicion.sesiones.map(({id})=>({id,...control?.estado(a.id,id)}))}));
  return <PanelAsistencia edicion={edicion} filas={filas} aviso={!!control?.avisos.length}
    sincronizar={actualizar.bind(null,id)} cambiar={cambiar.bind(null,id)} />;
}

export default async function EdicionPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{estado?:string}>}) {
  const id=Number((await params).id);
  const {admin}=await requireAdmin();
  if(!Number.isSafeInteger(id)||[2,6].includes(id)) notFound();
  const {data:curso}=await admin.from("cursos").select("titulo").eq("id",id).maybeSingle();
  if(!curso) notFound();
  const config=await configuracion(admin,id);
  const agenda=await agendaCurso(admin,id);
  const lista=await programa(admin,id,config);
  const estado=(await searchParams).estado;
  return <div style={{maxWidth:1000,margin:"auto"}}>
    {!lista && <a href={`/admin/cursos/${id}`}>← {curso.titulo}</a>}
    {estado==="ok" && <p role="status">Edición guardada.</p>}
    {estado==="error" && <p role="alert">No se pudo guardar. Selecciona al menos un directo del curso y revisa los porcentajes.</p>}
    {config && !lista && <p role="alert">Falta un directo. Revisa las sesiones antes de emitir certificados.</p>}
    <details open={!lista} style={{paddingBlock:20,borderBottom:"1px solid var(--borde)",marginBottom:24}}>
      <summary style={{cursor:"pointer",color:"var(--oro)"}}>Configurar edición · {curso.titulo}</summary>
      <p style={{marginBlock:16,fontSize:14,color:"var(--texto-suave)"}}>Usa un curso distinto para cada edición. Las fechas y la duración se toman de <a style={{color:'var(--oro)'}} href="/admin/directos">Directos</a>. Guardar aquí no abre ventas.</p>
      {!agenda.length ? <p><a href="/admin/directos">Programa los directos de este curso</a> para elegir las sesiones que cuentan para la asistencia.</p> :
      <form action={guardar.bind(null,id)} style={{display:"grid",gap:16,maxWidth:650}}>
        <style>{`.config-edicion{display:block;width:100%;margin-top:5px;border:1px solid var(--borde);padding:10px;border-radius:6px;background:#151519;color:white}`}</style>
        <label>Título y edición en el certificado<input className="config-edicion" required name="nombre" minLength={2} maxLength={72} defaultValue={config?.nombre??curso.titulo.slice(0,72)} /></label>
        {agenda.map(s=><label key={s.id}><input type="checkbox" name="sesion" value={s.id} defaultChecked={config?config.lecciones.includes(s.id):!s.cancelada}/> {s.fecha.split("-").reverse().join("/")} · {s.titulo} · {s.minutos} min {s.cancelada?"· Cancelada":""}</label>)}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
          <label>Directo (%)<input className="config-edicion" type="number" min={1} max={100} name="directo" defaultValue={config?.directo??80} required/></label>
          <label>Grabación (%)<input className="config-edicion" type="number" min={1} max={100} name="grabacion" defaultValue={config?.grabacion??90} required/></label>
        </div>
        <label><input type="checkbox" name="certificado" defaultChecked={config?.certificado}/> Habilitar el certificado al terminar todos los directos y acreditar cada sesión</label>
        <p style={{fontSize:13}}>Se certifica la suma de los minutos seleccionados. Una sesión cancelada bloquea la emisión hasta que la reprogrames o la desmarques.</p>
        <button className="btn-primary">Guardar edición</button>
      </form>}
    </details>
    {lista && <Lista id={id}/>}
  </div>;
}
