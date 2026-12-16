import ClaseIndividualAviso from "@/components/ClaseIndividualAviso";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteNav from "@/components/SiteNav";
import Footer from "@/components/Footer";
import temario from "@/data/temario-laboratorio-2526.json";

// El temario detallado solo existe para El Laboratorio del Entrenador 25/26.
const SLUG = "laboratorio-2526";

// Las dos lecciones completas de muestra (las mismas del Black Friday y de las páginas de entidades).
const BUNNY_LIBRARY_ID = "667464";
const exampleVideos = [
  { id: "1fb67132-41e2-44f4-b0ea-f527aa066a85", title: "Defensa Show · Defensa del bloqueo directo" },
  { id: "d6446f73-61b6-4524-9464-e93f5187b13e", title: "Sistemas para tiradores · Sistemas de ataque" },
];

type Video = {
  n: string;
  titulo: string;
  duracion: string;
  charla: boolean;
  resumen: string;
  objetivos: string[];
  principal: string;
};
type Capitulo = { n: number; titulo: string; meta: string; objetivos: string[]; videos: Video[] };

const capitulos = temario as Capitulo[];
const totalVideos = capitulos.reduce((a, c) => a + c.videos.length, 0);

export const metadata: Metadata = {
  title: "Temario detallado — El Laboratorio del Entrenador 25/26",
  description:
    "Los 9 capítulos y los 52 vídeos de El Laboratorio del Entrenador, con el resumen y los objetivos de aprendizaje de cada uno.",
};

export default async function TemarioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug !== SLUG) notFound();

  return (
    <>
      <SiteNav />

      <div style={{ paddingTop: 64, background: "var(--oscuro)", borderBottom: "1px solid var(--borde)" }}>
        <div className="container" style={{ maxWidth: 860, paddingTop: 60, paddingBottom: 56 }}>
          <a href={`/cursos/${SLUG}`} style={{ color: "var(--texto-suave)", fontSize: 13, textDecoration: "none", display: "inline-block", marginBottom: 24 }}>
            ← El Laboratorio del Entrenador
          </a>
          <p className="section-label">Temario detallado</p>
          <h2 style={{ fontSize: "clamp(28px, 5vw, 46px)", marginBottom: 20 }}>
            Qué hay dentro, vídeo a vídeo.
          </h2>
          <p style={{ fontSize: 17, color: "var(--texto-suave)", lineHeight: 1.7, marginBottom: 12 }}>
            {capitulos.length} capítulos y {totalVideos} vídeos, más una clase individual conmigo al terminar. De cada vídeo puedes leer de qué trata y qué objetivos persigue. Los resúmenes describen lo que Jorge Lorenzo explica en cada vídeo; el curso no incluye evaluación.
          </p>
        </div>
      </div>

      <section style={{ paddingTop: 48, paddingBottom: 100 }}>
        <div className="container" style={{ maxWidth: 860 }}>
          {/* Lecciones de muestra */}
          <div style={{ marginBottom: 56 }}>
            <p className="section-label">Lecciones de muestra</p>
            <p style={{ fontSize: 15, color: "var(--texto-suave)", marginBottom: 18 }}>
              Mira dos lecciones completas del curso.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
              {exampleVideos.map((video) => (
                <div key={video.id}>
                  <div style={{ position: "relative", aspectRatio: "16 / 9", borderRadius: 8, overflow: "hidden", background: "#000" }}>
                    <iframe
                      src={`https://iframe.mediadelivery.net/embed/${BUNNY_LIBRARY_ID}/${video.id}?autoplay=false&preload=false&responsive=true&primaryColor=c9a84c&muted=false&loop=false&captions=false`}
                      title={video.title}
                      loading="lazy"
                      allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                      allowFullScreen
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
                    />
                  </div>
                  <p style={{ fontSize: 13, color: "var(--texto-suave)", marginTop: 8 }}>{video.title}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Índice */}
          <div role="navigation" aria-label="Capítulos" style={{ marginBottom: 56 }}>
            <p className="section-label">Capítulos</p>
            <ol style={{ listStyle: "none", display: "grid", gap: 8, padding: 0, margin: 0 }}>
              {capitulos.map((c) => (
                <li key={c.n}>
                  <a href={`#capitulo-${c.n}`} style={{ display: "flex", gap: 12, color: "var(--texto)", textDecoration: "none", fontSize: 15 }}>
                    <span style={{ color: "var(--oro)", fontWeight: 700, minWidth: 22 }}>{c.n}</span>
                    <span>{c.titulo}</span>
                    <span style={{ color: "var(--texto-suave)", fontSize: 13, marginLeft: "auto", whiteSpace: "nowrap" }}>{c.meta}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>

          {capitulos.map((c) => (
            <article key={c.n} id={`capitulo-${c.n}`} style={{ marginBottom: 72, scrollMarginTop: 90 }}>
              <p className="section-label">Capítulo {c.n}</p>
              <h3 style={{ fontSize: "clamp(22px, 3.2vw, 30px)", marginBottom: 6 }}>{c.titulo}</h3>
              <p style={{ fontSize: 14, color: "var(--oro)", fontWeight: 700, marginBottom: 20 }}>{c.meta}</p>

              <p style={{ fontSize: 14, color: "var(--texto-suave)", marginBottom: 10 }}>Al terminar, el entrenador podrá:</p>
              <ul style={{ listStyle: "disc", display: "grid", gap: 8, paddingLeft: 20, marginBottom: 28, color: "var(--texto-suave)", fontSize: 15, lineHeight: 1.6 }}>
                {c.objetivos.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>

              <div style={{ display: "grid", gap: 10 }}>
                {c.videos.map((v) => (
                  <details key={v.n} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 8 }}>
                    <summary style={{ cursor: "pointer", padding: "14px 18px", display: "flex", gap: 12, alignItems: "baseline", listStyle: "none" }}>
                      <span style={{ color: "var(--oro)", fontWeight: 700, fontSize: 13, minWidth: 28 }}>{v.n}</span>
                      <span style={{ fontWeight: 600, fontSize: 15, flex: 1 }}>
                        {v.titulo}
                        {v.charla && (
                          <span style={{ marginLeft: 10, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: "var(--oro)", border: "1px solid var(--oro)", padding: "2px 6px", borderRadius: 4 }}>
                            Charla
                          </span>
                        )}
                      </span>
                      <span style={{ color: "var(--texto-suave)", fontSize: 13, whiteSpace: "nowrap" }}>{v.duracion}</span>
                    </summary>
                    <div style={{ padding: "0 18px 18px 58px", color: "var(--texto-suave)", fontSize: 14, lineHeight: 1.7 }}>
                      <p style={{ marginBottom: 14 }}>{v.resumen}</p>
                      <p style={{ color: "var(--texto)", fontWeight: 600, marginBottom: 6 }}>Objetivos de aprendizaje</p>
                      <ul style={{ listStyle: "disc", display: "grid", gap: 6, paddingLeft: 18, marginBottom: 14 }}>
                        {v.objetivos.map((o) => (
                          <li key={o}>{o}</li>
                        ))}
                      </ul>
                      <p>
                        <span style={{ color: "var(--texto)", fontWeight: 600 }}>Competencia principal: </span>
                        {v.principal}
                      </p>
                    </div>
                  </details>
                ))}
              </div>
            </article>
          ))}

          <ClaseIndividualAviso style={{ marginBottom: 28 }} />

          <div style={{ padding: "28px 32px", background: "rgba(201,168,76,0.06)", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
            <div>
              <p style={{ fontWeight: 700, marginBottom: 4 }}>¿Quieres verlo por dentro?</p>
              <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>Mira la página del curso y las lecciones de muestra.</p>
            </div>
            <a href={`/cursos/${SLUG}`} className="btn-primary" style={{ fontSize: 14, whiteSpace: "nowrap", textDecoration: "none" }}>
              Ir al curso →
            </a>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
