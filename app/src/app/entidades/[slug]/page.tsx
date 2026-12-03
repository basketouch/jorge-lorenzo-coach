import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Footer from "@/components/Footer";
import temario from "@/data/temario-laboratorio-2526.json";
import { COLABORACION_HASTA, PRECIO_ENTIDAD, PRECIO_PUBLICO, entidades } from "@/data/entidades";
import styles from "../../black-friday-laboratorio/page.module.css";

const CURSO = "laboratorio-2526";
const bunnyLibraryId = "667464";
// Las dos lecciones completas de muestra (las mismas del Black Friday).
const exampleVideos = [
  { id: "1fb67132-41e2-44f4-b0ea-f527aa066a85", title: "Defensa Show · Defensa del bloqueo directo" },
  { id: "d6446f73-61b6-4524-9464-e93f5187b13e", title: "Sistemas para tiradores · Sistemas de ataque" },
];

type Capitulo = { n: number; titulo: string; meta: string };
const capitulos = temario as Capitulo[];
const totalVideos = (temario as { videos: unknown[] }[]).reduce((a, c) => a + c.videos.length, 0);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const entidad = entidades.find((e) => e.slug === slug);
  const title = entidad
    ? `El Laboratorio del Entrenador · Condiciones para ${entidad.nombre}`
    : "El Laboratorio del Entrenador";
  return { title, robots: { index: false, follow: false } };
}

export default async function EntidadLanding({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entidad = entidades.find((e) => e.slug === slug);
  if (!entidad) notFound();

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {entidad.logo ? (
            <Image src={entidad.logo} alt={`Logo de ${entidad.nombre}`} width={120} height={40} style={{ height: 40, width: "auto", objectFit: "contain" }} />
          ) : (
            <span style={{ border: "1px dashed #8a7a3a", borderRadius: 6, padding: "6px 12px", fontSize: 11, letterSpacing: "0.1em" }}>LOGO DE LA ENTIDAD</span>
          )}
          <span style={{ opacity: 0.5 }}>×</span>
          <span>JORGE <strong>LORENZO</strong></span>
        </span>
        <span>CONDICIONES PARA MIEMBROS</span>
      </div>

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>EL LABORATORIO DEL ENTRENADOR<span className={styles.eyebrowExtra}> · 25/26</span></p>
          <h1>Condiciones especiales<br /><em>para los miembros de {entidad.nombre}.</em></h1>
          <p className={styles.forWhom}>Para entrenadores que quieren llegar a cada sesión y a cada partido con las ideas claras.</p>
          <p className={styles.intro}>
            {totalVideos} vídeos en {capitulos.length} capítulos y 23 h 24 min de formación en vídeo de Jorge Lorenzo: estilos de juego, defensa, técnica individual, sistemas de ataque, planificación de entrenamientos y scouting.
          </p>
          <p className={styles.credentials}><strong>Jorge Lorenzo</strong> · Campeón del Mundo 2019 y de Europa 2022 · Entrenador ayudante de la Selección Española 2017–2025</p>

          <div className={styles.offer}>
            <div>
              <span>MIEMBROS DE {entidad.nombre.toUpperCase()}</span>
              <p>Precio público <s>{PRECIO_PUBLICO}</s></p>
              <p className={styles.perHour}>Disponible hasta el {COLABORACION_HASTA}</p>
            </div>
            <strong>{PRECIO_ENTIDAD}</strong>
            <p className={styles.offerNote}>Código de la entidad aplicado al abrir el pago</p>
          </div>

          <div className={styles.cta}>
            <button
              type="button"
              disabled
              style={{ width: "100%", padding: "19px", fontSize: 17, fontWeight: 900, border: 0, borderRadius: 8, background: "#d8b33f", color: "#0a0a0a", opacity: 0.55, cursor: "not-allowed" }}
            >
              Quiero el Laboratorio completo →
            </button>
            <p className={styles.checkoutNote}>Maqueta: el pago con el código de la entidad se activará más adelante.</p>
          </div>
        </div>

        <div className={styles.heroVisual}>
          <p className={styles.videoLabel}>Mira estas dos lecciones completas</p>
          <div className={styles.heroVideos}>
            {exampleVideos.map((video, index) => (
              <div className={styles.heroVideo} key={video.id}>
                <iframe
                  src={`https://iframe.mediadelivery.net/embed/${bunnyLibraryId}/${video.id}?autoplay=false&preload=${index === 0}&responsive=true&primaryColor=c9a84c&muted=false&loop=false&captions=false`}
                  title={video.title}
                  loading={index === 0 ? "eager" : "lazy"}
                  allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                  allowFullScreen
                />
              </div>
            ))}
          </div>
          <div className={`${styles.stats} ${styles.videoStats}`}>
            <div><strong>{capitulos.length}</strong><span>capítulos</span></div>
            <div><strong>{totalVideos}</strong><span>vídeos</span></div>
            <div><strong>23 h 24</strong><span>de vídeo</span></div>
          </div>
        </div>
      </section>

      <section className={styles.proof}>
        <p className={styles.sectionLabel}>QUÉ HAY DENTRO</p>
        <div className={styles.proofHeading}>
          <h2>Nueve capítulos,<br />vídeo a vídeo.</h2>
          <p>
            Cada capítulo tiene su resumen y sus objetivos de aprendizaje.{" "}
            <Link href={`/cursos/${CURSO}/temario`} style={{ color: "#d8b33f" }}>Ver el temario detallado →</Link>
          </p>
        </div>
        <div className={styles.moduleGrid}>
          {capitulos.map((c) => (
            <div className={styles.moduleCard} key={c.n}>
              <span>{String(c.n).padStart(2, "0")}</span>
              <div>
                <strong>{c.titulo}</strong>
                <p>{c.meta}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.finalCta}>
        <p className={styles.sectionLabel}>CONDICIÓN PARA MIEMBROS DE {entidad.nombre.toUpperCase()} · HASTA EL {COLABORACION_HASTA.toUpperCase()}</p>
        <h2>El Laboratorio completo.<br /><em>{PRECIO_ENTIDAD}.</em></h2>
        <p className={styles.checkoutNote}>
          ¿Dudas? Escribe a <a href="mailto:info@jorgelorenzo.coach" style={{ color: "#d8b33f" }}>info@jorgelorenzo.coach</a>
        </p>
      </section>

      <Footer />
    </main>
  );
}
