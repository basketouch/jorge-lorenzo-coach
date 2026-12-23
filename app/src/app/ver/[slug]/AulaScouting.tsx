import Disponibilidad from "./Disponibilidad";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase-admin";
import RefreshSchedule from "./RefreshSchedule";

type Session = {
  id: number; titulo: string; orden: number; portada_url: string | null;
  lecciones_curso: { id: number; duracion: string | null; orden: number }[];
};
type Live = { leccion_id: number; fecha_inicio: string; duracion_minutos: number; acceso_previo_minutos: number; estado: string };
const format = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
});

export default async function AulaScouting({ title, slug, edition, modules, notice }: {
  notice?: string;
  title: string; slug: string; edition: string; modules: Session[];
}) {
  const admin = createAdminClient();
  const ids = modules.flatMap(m => m.lecciones_curso.map(l => l.id));
  const videos = new Set<number>();
  const schedule = new Map<number, Live>();
  if (ids.length) {
    const { data } = await admin.from("lecciones_curso").select("id")
      .in("id", ids).not("video_id", "is", null).neq("video_id", "");
    for (const row of data ?? []) videos.add(row.id);
    if (process.env.DAILY_CLASSROOM_ENABLED === "true") {
      const { data: live } = await admin.from("lecciones_directo")
        .select("leccion_id,fecha_inicio,duracion_minutos,acceso_previo_minutos,estado").in("leccion_id", ids);
      for (const row of live ?? []) schedule.set(row.leccion_id, row);
    }
  }
  const [heading, ...subtitle] = title.split(": ");
  // Hora del servidor en esta visita autenticada.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  return <main className="container" style={{paddingTop:120, paddingBottom:32}}>
    <Link href="/cuenta" style={{color:"var(--texto-suave)"}}>← Mis cursos</Link>
    <p className="section-label" style={{marginTop:36}}>Aula privada · {edition || "1.ª edición"}</p>
    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:16,marginBottom:36}}>
      <div>
        <h1 style={{fontSize:"clamp(30px,4vw,54px)",lineHeight:1.12}}>{heading}</h1>
        <p style={{fontSize:21,color:"var(--texto-suave)",marginTop:8}}>{subtitle.join(": ").replace(/^del /,"Del ")}</p>
      </div>
      <span>{modules.length === 3 ? "3 directos en 8 días + 1 clase individual · 6 h 45 min" : modules.length === 1 ? "1 sesión" : modules.length + " sesiones"}</span>
    </div>
    {modules.length===3 && <Disponibilidad notice={notice} now={now} />}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,300px),1fr))",gap:20}}>
      {modules.map(m => {
        const product = m.orden === 2 ? "CutSports" : m.orden === 3 ? "DrawSports" : "";
        const cover = m.portada_url || "/scouting/dia-" + m.orden + ".webp" + (product ? "?v=2" : "");
        return <article key={m.id} style={{display:"flex",flexDirection:"column",borderRadius:14,overflow:"hidden",background:"var(--card)",border:"1px solid var(--borde)"}}>
          <div style={{position:"relative",aspectRatio:"1100/688"}}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cover} alt={m.portada_url ? "" : product} style={{width:"100%",height:"100%",position:"absolute",objectFit:"cover"}} />
            <strong style={{position:"absolute",inset:"auto 0 0",padding:"36px 20px 14px",background:"linear-gradient(transparent,rgba(0,0,0,.8))",color:"#f0c44f",fontSize:"clamp(24px, 3vw, 32px)",fontWeight:900,fontStyle:"italic"}}>SESIÓN {m.orden}</strong>
          </div>
          <div style={{padding:22,display:"flex",flexDirection:"column",gap:14,flex:1}}>
            <span style={{color:"var(--oro)"}}>{m.lecciones_curso[0]?.duracion?.replace(/^2 h$/, "2 horas")}{product && ` · ${product}`}</span>
            <h2 style={{fontSize:21,lineHeight:1.3,marginBottom:10}}>{m.titulo.replace(/^Sesión\s+\d+\s*·\s*/i,"")}</h2>
            <div style={{marginTop:"auto"}}>
              {[...m.lecciones_curso].sort((a,b)=>a.orden-b.orden).map(l => {
                const live = schedule.get(l.id);
                const start = live ? Date.parse(live.fecha_inicio) : NaN;
                const planned = live && ["programada","en_directo"].includes(live.estado);
                const open = planned && now >= start-live.acceso_previo_minutos*60000 && now <= start+live.duracion_minutos*60000;
                const pending = planned && now < start-live.acceso_previo_minutos*60000;
                const label = open ? "Acceder al directo" : pending ? "Ver sesión" : videos.has(l.id) ? "Ver grabación" : null;
                return <div key={l.id}>
                  {live && live.estado !== "cancelada" && <p style={{marginBottom:12}}>{format.format(start)} · Madrid</p>}
                  {label ? <Link prefetch={false} href={`/ver/${slug}/${l.id}`} className="btn-primary">{label} →</Link>
                    : <span style={{display:"inline-block",border:"1px solid var(--borde)",padding:"12px 18px",borderRadius:6}}>{live?.estado === "cancelada" ? "Sesión cancelada" : "Próximamente"}</span>}
                </div>;
              })}
            </div>
          </div>
        </article>;
      })}
    </div>
    {schedule.size > 0 && <RefreshSchedule />}
  </main>;
}
