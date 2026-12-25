import {catalog,courseFolder} from "@/lib/bunny-catalog";
import Library from "../../videos/Library";
import {CourseProvider} from "../../videos/CourseContext";
import CourseEditionLabel from "@/components/CourseEditionLabel";
import { readCourseEdition } from "@/lib/curso-landing";
import { requireAdmin } from "@/lib/admin-guard";
import { notFound } from "next/navigation";
import AddLeccionForm from "../AddLeccionForm";
import AddModuloForm from "../AddModuloForm";
import CursoEditor from "../CursoEditor";
import LeccionesOrdenables from "../LeccionesOrdenables";
import ModuloEditor from "../ModuloEditor";
import ModuloTitulo from "../ModuloTitulo";
import EliminarCurso from "./EliminarCurso";
import ImportarTemario from "./ImportarTemario";

export default async function AdminCursoDetalle({ params,searchParams }: { searchParams:Promise<{tab?:string}>; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { admin } = await requireAdmin();

  const { data: curso } = await admin
    .from("cursos")
    .select("*, modulos(*, lecciones_curso(*))")
    .eq("id", id)
    .single();

  if (!curso) notFound();

  const videos=(await searchParams).tab==="videos";
  const media=videos?await (async()=>{
    const data=await catalog(admin);
    const target=await courseFolder(admin,curso,data.folders);
    return {data,target};
  })().catch(()=>null):null;
  const modulos = [...(curso.modulos ?? [])].sort((a, b) => a.orden - b.orden);

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <a href="/admin/cursos" style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none" }}>
          ← Todos los cursos
        </a>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16, marginTop: 20, paddingBottom: 20, borderBottom: "2px solid var(--oro)" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            {readCourseEdition(curso.landing_config) && <div className="course-edition-card"><CourseEditionLabel edition={readCourseEdition(curso.landing_config)} /></div>}
            <h2 style={{ fontSize: 24, color: "var(--blanco)", marginBottom: 4 }}>{curso.titulo}</h2>
            <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>
              slug: <code style={{ color: "var(--oro)", overflowWrap: "anywhere" }}>{curso.slug}</code> ·{" "}
              {modulos.length} módulos
            </p>
          </div>
          <a
            href={`/cursos/${encodeURIComponent(curso.slug)}?preview=1`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: 12, fontWeight: 600, padding: "6px 14px", borderRadius: 6,
              border: "1px solid var(--borde)", color: "var(--texto-suave)",
              textDecoration: "none", whiteSpace: "nowrap",
            }}
          >
            ↗ Previsualizar página
          </a>
          <span style={{
            fontSize: 11, fontWeight: 700, padding: "4px 12px", borderRadius: 4,
            background: curso.activo ? "rgba(74,170,100,0.1)" : "rgba(200,80,80,0.1)",
            color: curso.activo ? "#4aa" : "#e06",
            border: `1px solid ${curso.activo ? "#4aa" : "#e06"}`,
          }}>
            {curso.activo ? "Activo" : "Inactivo"}
          </span>
          <EliminarCurso cursoId={curso.id} titulo={curso.titulo} />
        </div>
      </div>

      <nav aria-label="Secciones del curso" style={{display:"flex",gap:22,marginBottom:24,borderBottom:"1px solid var(--borde)"}}>
        {[["Contenido",""],["Vídeos","?tab=videos"]].map(([label,suffix])=>{
          const active=videos===Boolean(suffix);
          return <a key={label} href={"/admin/cursos/"+curso.id+suffix} aria-current={active?"page":undefined}
            style={{padding:"8px 4px",fontWeight:600,color:active?"var(--oro)":"var(--texto-suave)",borderBottom:active?"3px solid var(--oro)":"none"}}>{label}</a>
        })}
      </nav>
      {videos ? (media?<Library data={media.data} course={media.target}/>:<p role="alert">No se pudo verificar la carpeta del curso. <a href="/admin/videos">Revisar biblioteca</a></p>) : <CourseProvider id={curso.id}>
      {![2,6].includes(curso.id) && <a className="btn-secondary" style={{marginBottom:20}} href={`/admin/cursos/${curso.id}/edicion`}>Edición y asistencia →</a>}
      {curso.id === 6 && <a className="btn-secondary" style={{marginBottom:20}} href="/admin/cursos/6/horarios">Disponibilidad y horarios →</a>}
      {curso.id === 6 && <a className="btn-secondary" style={{marginBottom:20}} href="/admin/cursos/6/asistencia">Asistencia a los directos →</a>}
      {curso.id === 6 && !curso.activo && !curso.en_venta && <div style={{marginBottom:20,padding:16,border:"1px solid var(--borde)",borderRadius:8}}><strong>Stripe · Scouting</strong><p style={{fontSize:13,color:"var(--texto-suave)",margin:"6px 0 12px"}}>Consulta los enlaces de preventa y venta ordinaria sin abrir inscripciones.</p><a className="btn-secondary" href="/admin/cursos/6/stripe">Comprobar enlaces de pago →</a></div>}

      <CursoEditor curso={{
        id: curso.id,
        landing_config: curso.landing_config,
        totalModulos: modulos.length,
        totalLecciones: modulos.reduce((acc: number, m: { lecciones_curso?: unknown[] }) => acc + (m.lecciones_curso?.length ?? 0), 0),
        slug: curso.slug,
        titulo: curso.titulo,
        descripcion: curso.descripcion,
        precio: curso.precio,
        stripe_price_id: curso.stripe_price_id,
        en_venta: curso.en_venta,
        activo: curso.activo,
        portada_url: curso.portada_url,
        descripcion_larga: curso.descripcion_larga,
        duracion_texto: curso.duracion_texto,
        para_quien: curso.para_quien,
        lo_que_trabajamos: curso.lo_que_trabajamos,
        videos_preview: curso.videos_preview,
        skool_precio: curso.skool_precio,
        skool_precio_original: curso.skool_precio_original,
        skool_url: curso.skool_url,
        web_precio: curso.web_precio,
        web_precio_original: curso.web_precio_original,
        fecha_apertura_texto: curso.fecha_apertura_texto,
        fecha_apertura: curso.fecha_apertura,
        fecha_cierre: curso.fecha_cierre,
      }} />

      <ImportarTemario cursoId={curso.id} nextOrdenModulo={modulos.length + 1} />

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {modulos.map((modulo) => {
          const lecciones = [...(modulo.lecciones_curso ?? [])].sort((a, b) => a.orden - b.orden);

          return (
            <div key={modulo.id} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 8, padding: 20 }}>
              <ModuloTitulo id={modulo.id} orden={modulo.orden} titulo={modulo.titulo} />

              <LeccionesOrdenables lecciones={lecciones} cursoSlug={curso.slug} />

              <AddLeccionForm moduloId={modulo.id} nextOrden={lecciones.length + 1} />
              <ModuloEditor modulo={{
                id: modulo.id,
                titulo: modulo.titulo,
                orden: modulo.orden,
                fecha_apertura: modulo.fecha_apertura,
                fecha_cierre_venta: modulo.fecha_cierre_venta,
                precio: modulo.precio,
                stripe_price_id: modulo.stripe_price_id,
                portada_url: modulo.portada_url,
              }} />
            </div>
          );
        })}

        <AddModuloForm cursoId={curso.id} nextOrden={modulos.length + 1} />
      </div>
      </CourseProvider>}
    </>
  );
}
