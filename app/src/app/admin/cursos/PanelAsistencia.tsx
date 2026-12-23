import { fechaSesion, type Edicion } from "@/lib/asistencia-curso";

type Props = {
  edicion: Edicion;
  filas: {
    id: string;
    nombreCompleto: string;
    email: string;
    sesiones: {id:number; manual?:boolean; completa?:boolean; vivo?:number|null; grabado?:number|null}[];
  }[];
  aviso: boolean;
  sincronizar: () => Promise<void>;
  cambiar: (form: FormData) => Promise<void>;
};

export default function PanelAsistencia({edicion, filas, aviso, sincronizar, cambiar}: Props) {
  const fechas = edicion.sesiones.map(s => fechaSesion(s.fecha));
  const columnas = edicion.sesiones.length;
  const porcentaje = (n?:number|null) => n == null ? "—" : n+" %";
  return <main className="panel-asistencia">
    <style>{`
      .panel-asistencia{max-width:1000px;margin:0 auto;color:var(--texto,#fafafa);font-size:14px;line-height:1.45;--at-muted:#a2a3ae;--at-line:#28292f}
      .panel-asistencia a,.panel-asistencia button,.panel-asistencia summary{cursor:pointer}
      .panel-asistencia a,.panel-asistencia .muted,.panel-asistencia .cab{color:var(--at-muted);font-size:13px}
      .panel-asistencia :is(a,button,summary):hover{color:var(--oro)}
      .panel-asistencia .titulo{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 24px}
      .panel-asistencia h1{font-size:clamp(24px,3vw,32px);font-weight:700;letter-spacing:-.035em;line-height:1.2}
      .panel-asistencia button{display:inline-flex;align-items:center;gap:7px;background:none;border:1px solid #383941;border-radius:8px;color:#dedee4;font:inherit;font-size:13px;padding:8px 12px}
      .panel-asistencia .lista{background:#141519;border:1px solid var(--at-line);border-radius:13px;overflow-x:auto}
      .panel-asistencia .fila{display:grid;grid-template-columns:minmax(130px,1fr) repeat(${columnas},clamp(68px,10vw,110px)) 18px;align-items:center;text-align:center;padding:16px 20px;gap:6px}
      .panel-asistencia .fila>:first-child{text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .panel-asistencia .cab{background:#101114;padding-block:12px;font-weight:500}
      .panel-asistencia .alumno{border-top:1px solid var(--at-line)}
      .panel-asistencia summary{list-style:none}
      .panel-asistencia summary::-webkit-details-marker{display:none}
      .panel-asistencia .alumno summary:hover,.panel-asistencia .alumno[open] summary{background:#1b1c21}
      .panel-asistencia .marca{display:inline-grid;place-items:center;justify-self:center;width:24px;height:24px;border-radius:50%;font-weight:600;color:#888a95}
      .panel-asistencia .ok{background:#17362c;color:#8ce4b5}
      .panel-asistencia .manual{background:#362e1c;color:var(--oro)}
      .panel-asistencia .flecha{transition:transform .15s;color:var(--at-muted)}
      .panel-asistencia [open]>summary .flecha{transform:rotate(180deg)}
      .panel-asistencia .detalle{padding:0 20px 10px;background:#1b1c21;overflow-wrap:anywhere}
      .panel-asistencia .sesion{display:grid;grid-template-columns:1.4fr 1fr 1fr auto;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #32333a;font-size:13px}
      .panel-asistencia .sesion button{border:0;padding:6px 0;color:var(--oro);min-width:112px;justify-content:end}
      .panel-asistencia .ayuda{font-size:13px;color:var(--at-muted);margin-top:18px}
      .panel-asistencia .ayuda summary{display:flex;align-items:center;gap:6px;width:fit-content}
      .panel-asistencia .ayuda p{max-width:68ch;margin:10px 0}
      @container asistencia (max-width:630px){
        .panel-asistencia .fila{grid-template-columns:minmax(85px,1fr) repeat(${columnas},46px) 14px;padding:14px 10px;gap:2px;font-size:13px}
        .panel-asistencia .cab{font-size:11px}
        .panel-asistencia .detalle{padding:0 12px 8px}
        .panel-asistencia .sesion{grid-template-columns:1fr 1fr;gap:4px}
        .panel-asistencia .sesion button{grid-area:1/2}
        .panel-asistencia .sesion span:last-of-type{text-align:right}
      }
    `}</style>
    <a href={`/admin/cursos/${edicion.cursoId}`}>← {edicion.nombre}</a>
    <div className="titulo">
      <h1>Asistencia</h1>
      {filas.length > 0 && <form action={sincronizar}><button title="Actualizar datos de Daily">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 2v6h-6"/></svg>
        Actualizar
      </button></form>}
    </div>
    {aviso && <p role="alert" style={{marginBottom:12,color:"var(--oro)"}}>Daily pendiente de sincronizar. Inténtalo más tarde.</p>}
    {!filas.length ? <p className="muted">Todavía no hay alumnos inscritos.</p> :
    <div className="lista" style={{containerType:"inline-size",containerName:"asistencia"}}>
      <div className="fila cab"><span>{filas.length} {filas.length===1?"alumno":"alumnos"}</span>
        {edicion.sesiones.map(s=><span key={s.id}>{fechaSesion(s.fecha,true)}</span>)}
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
      <p>El verde indica que el alumno ha asistido al {edicion.directo} % del directo o ha visto el {edicion.grabacion} % de la grabación. El dorado indica una validación manual. Abre la fila del alumno para ver los porcentajes o validar una sesión.</p>
      <p>El certificado se habilita tras el último directo al completar todas las sesiones.</p>
    </details>
  </main>;
}
