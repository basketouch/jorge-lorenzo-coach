import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-guard";
import { createAdminClient } from "@/lib/supabase-admin";
import { analysisVideoId } from "@/lib/analysis-video";
import { scoutingRef, scoutingAttribution } from "@/lib/scouting-source";
import CollaborationVideo from "@/components/CollaborationVideo";
import ProgramLink from "./ProgramLink";
import "./analysis.css";

export const metadata = {
  title: "Del vídeo al entrenamiento | Jorge Lorenzo",
  description: "Cómo pasar del análisis del rival a una tarea en pista.",
  robots: { index: false, follow: false },
};

const slug = "scouting-del-analisis-al-plan-de-partido";
type Params = Record<string, string | string[] | undefined>;

export default async function Analysis({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const preview = params.preview === "1";
  if (preview) await requireAdmin();
  const video = await analysisVideoId(preview, typeof params.video === "string" ? params.video : undefined);
  if (!preview && !video) notFound();
  const { data: course } = await createAdminClient().from("cursos")
    .select("activo,portada_url").eq("id", 6).eq("slug", slug).maybeSingle();
  if (!course || (!preview && !course.activo)) notFound();

  const tags = scoutingAttribution(scoutingRef(params.utm_source, params.utm_campaign));
  if (tags.utm_campaign && typeof params.utm_content === "string" && /^[\w.-]{1,120}$/.test(params.utm_content)) {
    tags.utm_content = params.utm_content;
  }
  const query = preview ? "preview=1" : new URLSearchParams(tags).toString();
  const href = "/cursos/" + slug + (query ? "?" + query : "");

  return <main className="jl-analysis">
    <div className="ja-bar">
      <a href="/">JORGE <span>LORENZO</span></a>
      {preview && <small>Vista privada</small>}
    </div>
    <div className="ja-kicker">Scouting de baloncesto</div>
    <h1>Del vídeo al entrenamiento</h1>
    <p className="ja-lead">Has visto cómo juega el rival. ¿Qué eliges para trabajar mañana en pista con tu equipo?</p>
    <div className="ja-film">
      {video ? <CollaborationVideo videoId={video} loading="eager" title="Del vídeo al entrenamiento"
        src={`https://iframe.mediadelivery.net/embed/${process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID || "667464"}/${video}?autoplay=false&preload=true&responsive=true&primaryColor=c9a84c&muted=false&loop=false`} />
        : <><img src="/scouting/dia-2.webp" alt="Análisis de un partido con CutSports" /><small>Vídeo pendiente</small></>}
    </div>
    <aside className="ja-course" aria-labelledby="ja-title">
      <img src={course.portada_url || "/scouting/dia-1.webp"} alt="" />
      <div>
        <div className="ja-kicker">Curso online · 1.ª edición</div>
        <h2 id="ja-title">Scouting de baloncesto<small>Del análisis al plan de partido</small></h2>
        <p><strong>17, 20 y 24 de enero de 2027</strong> · En directo</p>
        <p>Tres sesiones de dos horas, acceso permanente a las grabaciones y una clase individual de 45 minutos conmigo.</p>
        <ProgramLink href={href} />
      </div>
    </aside>
  </main>;
}
