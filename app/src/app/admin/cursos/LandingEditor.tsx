"use client";
import { MAX_COURSE_EDITION_LENGTH } from "@/lib/curso-landing";
import type { LandingConfig, LandingLabels, LandingCard, LandingFaq, LandingPromo } from "@/lib/curso-landing";

type Props = { value: LandingConfig; onChange: (value: LandingConfig) => void; datosAuto: string[]; tarjetasAuto: LandingCard[]; incluyeAuto: string[] };
const field = { width: "100%", background: "var(--negro)", border: "1px solid var(--borde)", borderRadius: 4, padding: "8px 10px", color: "var(--blanco)", fontSize: 13, fontFamily: "inherit" } as const;
const button = { background: "transparent", border: "1px solid var(--borde)", borderRadius: 4, color: "var(--oro)", cursor: "pointer", padding: "6px 10px", fontSize: 12 } as const;
const groups: [string, [keyof LandingLabels, string][]][] = [
  ["Cabecera", [["kicker","Texto superior"],["edicion","Edición (opcional; vacío = ocultar)"],["avisoTitulo","Aviso destacado (título)"],["avisoTexto","Aviso destacado (texto)"],["precioReferencia","Etiqueta del precio de referencia"],["ofertaEtiqueta","Etiqueta de preventa (solo vista previa)"],["ofertaDetalle","Detalle de preventa (solo vista previa)"]]],
  ["Títulos y textos de secciones", [["programa","Título del programa"],["paraQuien","Público objetivo"],["masInfo","Título de información adicional"],["temarioIntro","Introducción temario detallado"],["temarioLink","Enlace temario detallado"],["muestraTitulo","Título de vídeos de muestra"],["muestraTexto","Texto de vídeos de muestra"],["temario","Título de temario"],["inscripcion","Título de inscripción"]]],
  ["Entrenador", [["instructorEtiqueta","Nombre / etiqueta"],["instructorTitulo","Titular"],["instructorFoto","URL de fotografía"],["instructorAlt","Descripción accesible de fotografía"],["instructorBio","Biografía breve"]]],
  ["Inscripción y botones", [["btnInscripcion","Botón ver inscripción"],["btnPrograma","Botón ver programa"],["btnComprar","Botón comprar"],["btnContinuar","Botón continuar"],["btnGratis","Botón acceso gratuito"],["btnSkool","Botón Skool"],["skoolEtiqueta","Etiqueta Skool"],["skoolDetalle","Detalle Skool"],["pagoDetalle","Detalle pago directo"],["proximamente","Título venta cerrada"],["aperturaDetalle","Texto próxima apertura"],["cerradoDetalle","Texto no disponible"]]],
  ["Preguntas y contacto", [["faqTitulo","Título FAQ"],["faqSubtitulo","Subtítulo FAQ"],["contactoTitulo","Titular contacto"],["contactoTexto","Texto contacto"],["contactoBoton","Botón contacto"]]],
  ["Promociones", [["promosTitulo","Título de ventajas"],["promosTexto","Explicación (opcionalidad)"]]],
];

function Text({ label, value, onChange, multiline = false, maxLength }: { label: string; value: string; onChange: (s: string) => void; multiline?: boolean; maxLength?: number }) {
  return <label style={{ display: "grid", gap: 4, fontSize: 12, color: "var(--texto-suave)" }}>{label}
    {multiline ? <textarea value={value} onChange={e => onChange(e.target.value)} rows={2} style={field} /> :
      <input maxLength={maxLength} value={value} onChange={e => onChange(e.target.value)} style={field} />}
  </label>;
}
function Strings({ title, items, onChange, onReset }: { title: string; items: string[]; onChange: (items:string[])=>void; onReset?:()=>void }) {
  return <div style={{ display:"grid", gap: 8 }}><strong style={{fontSize:13}}>{title}</strong>
    {items.map((item,i)=><div key={i} style={{display:"flex", gap:8}}><input aria-label={title+" "+(i+1)} value={item} onChange={e=>onChange(items.map((x,j)=>i===j?e.target.value:x))} style={field}/><button type="button" aria-label="Quitar elemento" style={button} onClick={()=>onChange(items.filter((_,j)=>i!==j))}>×</button></div>)}
    <div style={{display:"flex",gap:8}}><button type="button" style={button} onClick={()=>onChange([...items,""])}>+ Añadir</button>{onReset && <button type="button" style={button} onClick={onReset}>Usar valores automáticos</button>}</div>
  </div>;
}
function Rows<T extends object>({ title, items, fields, empty, onChange, onReset }: { title:string; items:T[]; fields:[keyof T,string][]; empty:T; onChange:(items:T[])=>void; onReset?:()=>void }) {
  return <div style={{display:"grid",gap:8}}><strong style={{fontSize:13}}>{title}</strong>
    {items.map((item,i)=><div key={i} style={{display:"grid",gap:8,border:"1px solid var(--borde)",borderRadius:6,padding:12}}>
      {fields.map(([key,label])=><Text key={String(key)} label={label} value={String(item[key]??"")} onChange={s=>onChange(items.map((x,j)=>i===j?{...x,[key]:s}:x))} multiline={["descripcion","detalle","a"].includes(String(key))}/>)}
      <button type="button" style={{...button,justifySelf:"end"}} onClick={()=>onChange(items.filter((_,j)=>i!==j))}>Quitar</button>
    </div>)}
    <div style={{display:"flex",gap:8}}><button type="button" style={button} onClick={()=>onChange([...items,{...empty}])}>+ Añadir</button>{onReset&&<button type="button" style={button} onClick={onReset}>Usar valores automáticos</button>}</div>
  </div>;
}
export default function LandingEditor({ value, onChange, datosAuto, tarjetasAuto, incluyeAuto }: Props) {
  const change = <K extends keyof LandingConfig>(key:K, next:LandingConfig[K])=>onChange({...value,[key]:next});
  return <div style={{ display:"grid",gap:16 }}>
    <p style={{fontSize:13,color:"var(--texto-suave)"}}>Edita la ficha visual. El título, portada y descripción corta del catálogo están en Info; los precios y fechas reales en Venta. Los mensajes de preventa son únicamente de vista previa hasta implementar el aforo.</p>
    <Text label="Resumen breve de cabecera (vacío = descripción corta)" value={value.resumen} onChange={s=>change("resumen",s)} multiline />
    <Strings title="Datos destacados" items={value.datos??datosAuto} onChange={v=>change("datos",v)} onReset={()=>change("datos",null)}/>
    <Rows<LandingCard> title="Tarjetas de aprendizaje" items={value.tarjetas??tarjetasAuto} fields={[["titulo","Título"],["descripcion","Descripción"],["etiqueta","Etiqueta (opcional)"],["icono","Icono: buscar, video, pista o emoji"]]} empty={{titulo:"",descripcion:"",etiqueta:"",icono:""}} onChange={v=>change("tarjetas",v)} onReset={()=>change("tarjetas",null)}/>
    <label style={{display:"flex",gap:8,alignItems:"center",fontSize:13}}><input type="checkbox" checked={value.mostrarInstructor} onChange={e=>change("mostrarInstructor",e.target.checked)}/> Mostrar sección del entrenador</label>
    <Strings title="Logros del entrenador" items={value.logros} onChange={v=>change("logros",v)}/>
    <Strings title="Qué incluye la inscripción" items={value.incluye??incluyeAuto} onChange={v=>change("incluye",v)} onReset={()=>change("incluye",null)}/>
    <Rows<LandingPromo> title="Promociones de software (eliminar todas para ocultar)" items={value.promociones} fields={[["nombre","Programa"],["oferta","Oferta"],["detalle","Condiciones y detalle"]]} empty={{nombre:"",oferta:"",detalle:""}} onChange={v=>change("promociones",v)}/>
    <Rows<LandingFaq> title="Preguntas frecuentes" items={value.preguntas} fields={[["q","Pregunta"],["a","Respuesta"]]} empty={{q:"",a:""}} onChange={v=>change("preguntas",v)}/>
    {groups.map(([name,fields])=><details key={name} style={{border:"1px solid var(--borde)",padding:12,borderRadius:6}}>
      <summary style={{cursor:"pointer",fontWeight:600,fontSize:13,color:"var(--oro)"}}>{name}</summary>
      <div style={{display:"grid",gap:10,marginTop:12}}>{fields.map(([key,label])=><Text key={key} label={label} value={value.labels[key]} maxLength={key === "edicion" ? MAX_COURSE_EDITION_LENGTH : undefined} onChange={s=>change("labels",{...value.labels,[key]:s})}/>)}</div>
    </details>)}
  </div>;
}
