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
  const filas = (alumnos ?? []).map(a => ({
    ...a,
    nombreCompleto: [a.nombre,a.apellido].filter(Boolean).join(" ") || a.email,
    sesiones: SESIONES_SCOUTING.map(id => ({
      id, ...control?.estado(a.id,id),
      manual: marcas?.some(m => m.user_id === a.id && m.leccion_id === id)
    }))
  }));
  const porcentaje = (n?:number|null) => n == null ? "—" : n+" %";
  return <main className="asistencia6">
    <style>{`
      .asistencia6{max-width:1000px;margin:0 auto;color:var(--texto,#fafafa);font-size:14px;line-height:1.45;--at-muted:#a2a3ae;--at-line:#28292f}
      .asistencia6 a,.asistencia6 button,.asistencia6 summary{cursor:pointer}
      .asistencia6 a,.asistencia6 .muted,.asistencia6 .cab{color:var(--at-muted);font-size:13px}
      .asistencia6 :is(a,button,summary):hover{color:var(--oro)}
      .asistencia6 .titulo{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 24px}
      .asistencia6 h1{font-size:clamp(24px,3vw,32px);font-weight:700;letter-spacing:-.035em;line-height:1.2}
      .asistencia6 button{display:inline-flex;align-items:center;gap:7px;background:none;border:1px solid #383941;border-radius:8px;color:#dedee4;font:inherit;font-size:13px;padding:8px 12px}
      .asistencia6 .lista{background:#141519;border:1px solid var(--at-line);border-radius:13px;overflow:hidden}
      .asistencia6 .fila{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,clamp(68px,10vw,110px)) 18px;align-items:center;text-align:center;padding:16px 20px;gap:6px}
      .asistencia6 .fila>:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .asistencia6 .cab{background:#101114;padding-block:12px;font-weight:500}
      .asistencia6 .alumno{border-top:1px solid var(--at-line)}
      .asistencia6 summary{list-style:none}
      .asistencia6 summary::-webkit-details-marker{display:none}
      .asistencia6 .alumno summary:hover,.asistencia6 .alumno[open] summary{background:#1b1c21}
      .asistencia6 .marca{display:inline-grid;place-items:center;justify-self:center;width:24px;height:24px;border-radius:50%;font-weight:600;color:#888a95}
      .asistencia6 .ok{background:#17362c;color:#8ce4b5}
      .asistencia6 .manual{background:#362e1c;color:var(--oro)}
      .asistencia6 .flecha{transition:transform .15s;color:var(--at-muted)}
      .asistencia6 [open]>summary .flecha{transform:rotate(180deg)}
      .asistencia6 .detalle{padding:0 20px 10px;background:#1b1c21;overflow-wrap:anywhere}
      .asistencia6 .sesion{display:grid;grid-template-columns:1.4fr 1fr 1fr auto;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #32333a;font-size:13px}
      .asistencia6 .sesion button{border:0;padding:6px 0;color:var(--oro);min-width:112px;justify-content:end}
      .asistencia6 .ayuda{font-size:13px;color:var(--at-muted);margin-top:18px}
      .asistencia6 .ayuda summary{display:flex;align-items:center;gap:6px;width:fit-content}
      .asistencia6 .ayuda p{max-width:68ch;margin:10px 0}
      @container asistencia (max-width:630px){
        .asistencia6 .fila{grid-template-columns:minmax(0,1fr) repeat(3,43px) 14px;padding:14px 10px;gap:2px;font-size:13px}
        .asistencia6 .cab{font-size:11px}
        .asistencia6 .detalle{padding:0 12px 8px}
        .asistencia6 .sesion{grid-template-columns:1fr 1fr;gap:4px}
        .asistencia6 .sesion button{grid-area:1/2}
        .asistencia6 .sesion span:last-of-type{text-align:right}
      }
    `}</style>
    <a href="/admin/cursos/6">← Scouting</a>
    <div className="titulo">
      <h1>Asistencia</h1>
      {control && <form action={sincronizar}><button title="Actualizar datos de Daily">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 2v6h-6"/></svg>
        Actualizar
      </button></form>}
    </div>
    {!!control?.avisos.length && <p role="alert" style={{marginBottom:12,color:"var(--oro)"}}>Daily pendiente de sincronizar. Inténtalo más tarde.</p>}
    {!filas.length ? <p className="muted">Todavía no hay alumnos inscritos.</p> :
    <div className="lista" style={{containerType:"inline-size",containerName:"asistencia"}}>
      <div className="fila cab"><span>{filas.length} {filas.length===1?"alumno":"alumnos"}</span>
        {fechas.map(d=><span key={d}>{d.split(" ")[1]} ene</span>)}
      </div>
      {filas.map(a => <details key={a.id} className="alumno">
        <summary className="fila">
          <strong title={a.nombreCompleto}>{a.nombreCompleto}</strong>
          {a.sesiones.map((s,i)=>{
            const estado=s.manual?"Validada manualmente":s.completa?"Completada":s.vivo!=null || s.grabado!=null?"En progreso":"Sin datos";
            const etiqueta=fechas[i]+" · "+estado;
            return <span key={s.id} role="img" aria-label={etiqueta} title={etiqueta} className={"marca "+(s.manual?"manual":s.completa?"ok":"")}>
              {s.completa?"✓":estado==="En progreso"?"◔":"—"}
            </span>;
          })}
          <svg className="flecha" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>
        </summary>
        <div className="detalle">
          <p className="muted" style={{paddingBottom:12}}>{a.email}</p>
          {a.sesiones.map((s,i)=><form key={s.id} action={cambiar} className="sesion">
            <strong>{fechas[i]}</strong>
            <span className="muted">Directo {porcentaje(s.vivo)}</span>
            <span className="muted">Grabación {porcentaje(s.grabado)}</span>
            <input type="hidden" name="alumno" value={a.id}/>
            <input type="hidden" name="sesion" value={s.id}/>
            <button name="accion" value={s.manual?"quitar":"marcar"} aria-label={(s.manual?"Quitar validación":"Validar asistencia")+" · "+fechas[i]+" · "+a.nombreCompleto}>
              {s.manual?"Quitar validación":"Validar asistencia"}
            </button>
          </form>)}
        </div>
      </details>)}
    </div>}
    <details className="ayuda"><summary>¿Cómo se acredita la asistencia? <span className="flecha">⌄</span></summary>
      <p>El verde indica que el alumno ha asistido al 80 % del directo o ha visto el 90 % de la grabación. El dorado indica una validación manual. Abre la fila del alumno para ver los porcentajes o validar una sesión.</p>
      <p>El certificado se habilita tras el último directo al completar las tres sesiones.</p>
    </details>
  </main>;
}
