import { seguimiento } from "@/lib/scouting-seguimiento";
import { requireAdmin } from "@/lib/admin-guard";
import { SESIONES_SCOUTING } from "@/lib/certificado";
import { fechas } from "@/lib/scouting-horas";
import { revalidatePath } from "next/cache";

const ruta = "/admin/cursos/6/asistencia";
async function inscritos() {
  const { admin } = await requireAdmin();
  const { data } = await admin.from("compras").select("user_id").eq("curso_id", 6).throwOnError();
  return { admin, ids: [...new Set((data ?? []).map(row => String(row.user_id)))] };
}

async function cambiar(form: FormData) {
  "use server";
  const { admin, ids } = await inscritos();
  const user_id = String(form.get("alumno"));
  const leccion_id = Number(form.get("sesion"));
  if (!ids.includes(user_id) || !SESIONES_SCOUTING.includes(leccion_id)) return;
  const tabla = admin.from("scouting_asistencia");
  if (form.get("accion") === "marcar") {
    await tabla.upsert({ user_id, leccion_id }).throwOnError();
  } else if (form.get("accion") === "quitar") {
    await tabla.delete().match({ user_id, leccion_id }).throwOnError();
  }
  revalidatePath(ruta);
}

async function sincronizar(){
  "use server";
  const {admin,ids}=await inscritos();
  if(ids.length) await seguimiento(admin,ids,true);
  revalidatePath(ruta);
}

export default async function Asistencia() {
  const { admin, ids } = await inscritos();
  const { data: alumnos } = ids.length ? await admin.from("usuarios").select("id,nombre,apellido,email").in("id", ids).order("nombre").throwOnError() : { data: [] };
  const control=ids.length ? await seguimiento(admin,ids) : null;
  const { data: marcas } = await admin.from("scouting_asistencia").select("user_id,leccion_id").throwOnError();
  return <main className="container" style={{paddingBlock:48}}>
    <a href="/admin/cursos/6">← Volver a Scouting</a>
    <h1>Asistencia a los directos</h1>
    <p>Se acredita cada sesión con el 80 % en Daily o el 90 % en Bunny. Puedes validar excepciones a mano. El certificado se abre al finalizar el último directo.</p>
    {!!control?.avisos.length && <p role="alert">Daily pendiente de sincronizar en {control.avisos.length} sesiones. Reintenta más tarde.</p>}
    {control && <form action={sincronizar}><button className="btn-secondary">Actualizar asistencia de Daily</button></form>}
    {!alumnos?.length && <p>Todavía no hay alumnos con inscripción completa.</p>}
    {alumnos?.map(a => <section key={a.id} style={{paddingBlock:20,borderBottom:"1px solid var(--borde)"}}>
      <strong>{a.nombre} {a.apellido} · {a.email}</strong>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:10}}>
        {SESIONES_SCOUTING.map((id,i) => {
          const asistio = marcas?.some(m => m.user_id === a.id && m.leccion_id === id);
          const e=control?.estado(a.id,id);
          return <form key={id} action={cambiar}>
            <p>Daily {e?.vivo==null?"—":e.vivo+" %"} · Bunny {e?.grabado==null?"—":e.grabado+" %"} {e?.completa?"✓":""}</p>
            <input type="hidden" name="alumno" value={a.id}/>
            <input type="hidden" name="sesion" value={id}/>
            <button className={asistio ? "btn-primary" : "btn-secondary"} name="accion" value={asistio ? "quitar" : "marcar"}>
              {fechas[i]} · {asistio ? "Quitar excepción" : "Validar excepción"}
            </button>
          </form>;
        })}
      </div>
    </section>)}
  </main>;
}