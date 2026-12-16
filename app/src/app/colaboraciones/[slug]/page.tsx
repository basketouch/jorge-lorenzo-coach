import ClaseIndividualAviso from "@/components/ClaseIndividualAviso";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Footer from "@/components/Footer";
import WhatsAppFlotante from "@/components/WhatsAppFlotante";
import StripeCheckoutButton from "@/components/StripeCheckoutButton";
import { createAdminClient } from "@/lib/supabase-admin";
import temario from "@/data/temario-laboratorio-2526.json";
import { avisoCorto, notaHoras } from "@/lib/entidad-origen";
import FotosCarrusel from "./FotosCarrusel";
import { COLABORACION_HASTA, PRECIO_ENTIDAD, PRECIO_PUBLICO, entidades } from "@/data/entidades";
import styles from "../../black-friday-laboratorio/page.module.css";

const CURSO = "laboratorio-2526";
const bunnyLibraryId = "667464";
// Las dos lecciones completas de muestra (las mismas del Black Friday).
const exampleVideos = [
  { id: "1fb67132-41e2-44f4-b0ea-f527aa066a85", title: "Defensa Show · Defensa del bloqueo directo" },
  { id: "d6446f73-61b6-4524-9464-e93f5187b13e", title: "Sistemas para tiradores · Sistemas de ataque" },
];

type Capitulo = { n: number; titulo: string; meta: string; videos: { titulo: string; charla: boolean }[] };
const fotoScariolo = { src: "/fotos/jorge-scariolo-eurobasket-2022.webp", alt: "Jorge Lorenzo con Sergio Scariolo tras ganar el Eurobasket 2022", pie: "Con Sergio Scariolo · Eurobasket 2022 🥇" };

// Mismo palmarés que la página de Black Friday.
const palmares = [
  { icon: "🥇", title: "Campeón del Mundo", sub: "Beijing 2019" },
  { icon: "🥇", title: "Campeón de Europa", sub: "Berlín 2022" },
  { icon: "🏀", title: "JJOO 2021 · 2024", sub: "Tokyo · París" },
  { icon: "🏀", title: "Mundial 2023 · Eurobasket 2025", sub: "Jakarta · Chipre" },
];

const capitulos = temario as Capitulo[];
const totalVideos = (temario as { videos: unknown[] }[]).reduce((a, c) => a + c.videos.length, 0);

const ctaStyle = { width: "100%", padding: "19px", fontSize: 17, fontWeight: 900, border: 0, borderRadius: 8, background: "#d8b33f", color: "#0a0a0a" } as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const entidad = entidades.find((e) => e.slug === slug);
  const title = entidad
    ? `El Laboratorio del Entrenador · Condiciones para ${entidad.nombre}`
    : "El Laboratorio del Entrenador";
  // Texto de la tarjeta al compartir el enlace (WhatsApp, redes): nombra a la entidad colaboradora.
  const corto = entidad ? (entidad.nombreCorto ?? entidad.nombre) : "";
  const tarjeta = entidad ? `Condiciones especiales ${entidad.titular ?? `para los miembros de ${corto}.`}` : title;
  const descripcion = entidad
    ? `El Laboratorio del Entrenador, de Jorge Lorenzo, en colaboración con ${entidad.nombre}: ${PRECIO_ENTIDAD} en lugar de ${PRECIO_PUBLICO}.`
    : undefined;
  return {
    title,
    robots: { index: false, follow: false },
    openGraph: { type: "website", siteName: "Jorge Lorenzo Coach", locale: "es_ES", title: tarjeta, description: descripcion },
    twitter: { card: "summary_large_image", title: tarjeta, description: descripcion },
  };
}

export default async function EntidadLanding({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entidad = entidades.find((e) => e.slug === slug);
  if (!entidad) notFound();
  const corto = entidad.nombreCorto ?? entidad.nombre;

  // El pago solo se activa si la entidad tiene su código de Stripe y el curso tiene precio.
  const { data: course } = await createAdminClient()
    .from("cursos")
    .select("stripe_price_id")
    .eq("slug", CURSO)
    .single();
  const pagoActivo = Boolean(entidad.codigo && course?.stripe_price_id);
  const checkoutMetadata = { slug: CURSO, growth_project: "jorge_lorenzo_coach", entidad: entidad.slug };

  return (
    <main className={styles.page}>
      <div className={styles.topbar}>
        <span>JORGE <strong>LORENZO</strong></span>
        <span>CONDICIONES PARA MIEMBROS</span>
      </div>

      <section style={{ maxWidth: 1240, margin: "0 auto", padding: "8px 28px 0" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 36, flexWrap: "wrap", padding: "32px 28px", border: "1px solid #8a7a3a", borderRadius: 14, background: "rgba(216,179,63,0.06)" }}>
          {entidad.logo ? (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 22 }}>
              <span style={entidad.logoSinFondo ? { display: "inline-flex" } : { background: "#fff", borderRadius: 12, padding: "10px 18px", display: "inline-flex" }}><Image src={entidad.logo} alt={`Logo de ${entidad.nombre}`} width={320} height={214} style={{ height: 120, width: "auto", maxWidth: "100%", objectFit: "contain" }} /></span>
              {entidad.nombreJuntoAlLogo && <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.02em" }}>{entidad.nombre}</span>}
            </span>
          ) : (
            <span style={{ border: "2px dashed #8a7a3a", borderRadius: 10, padding: "34px 44px", fontSize: 13, fontWeight: 800, letterSpacing: "0.14em", color: "#d8b33f" }}>LOGO DE LA ENTIDAD</span>
          )}
          <span style={{ fontSize: 40, opacity: 0.5 }}>×</span>
          <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: "-0.02em" }}>JORGE <span style={{ color: "#d8b33f" }}>LORENZO</span></span>
        </div>
        <p style={{ textAlign: "center", margin: "18px 0 0", fontSize: 13, fontWeight: 800, letterSpacing: "0.14em", color: "#aaa79f" }}>
          UNA COLABORACIÓN ENTRE {entidad.nombre.toUpperCase()} Y JORGE LORENZO
        </p>
      </section>

      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>EL LABORATORIO DEL ENTRENADOR<span className={styles.eyebrowExtra}> · 25/26</span></p>
          <h1>Condiciones especiales<br /><em>{entidad.titular ?? `para los miembros de ${corto}.`}{entidad.titularAsterisco && <a href="#nota-horas" style={{ color: "inherit", textDecoration: "none" }}>*</a>}</em></h1>
          <p className={styles.forWhom}>Para entrenadores que quieren llegar a cada sesión y a cada partido con las ideas claras.</p>
          <p className={styles.intro}>
            {totalVideos} vídeos en {capitulos.length} capítulos y 23 h 24 min de formación en vídeo de Jorge Lorenzo: estilos de juego, defensa, técnica individual, sistemas de ataque, planificación de entrenamientos y scouting. Incluye una clase individual conmigo de 45 min por videollamada (24 h 09 min en total) y un certificado de formación completada.
          </p>
          <p className={styles.credentials}><strong>Jorge Lorenzo</strong> · Campeón del Mundo 2019 y de Europa 2022 · Entrenador ayudante de la Selección Española 2017–2025</p>

          <div className={styles.offer}>
            <div>
              <span>MIEMBROS DE {corto.toUpperCase()}</span>
              <p>Precio público <s>{PRECIO_PUBLICO}</s></p>
              <p className={styles.perHour}>Disponible hasta el {COLABORACION_HASTA}</p>
            </div>
            <strong>{PRECIO_ENTIDAD}</strong>
            <p className={styles.offerNote}>Código de la entidad aplicado al abrir el pago</p>
          </div>

          <div className={styles.cta}>
            {pagoActivo ? (
              <>
                <StripeCheckoutButton priceId={course!.stripe_price_id} promotionCode={entidad.codigo} metadata={checkoutMetadata} style={ctaStyle}>
                  Quiero el Laboratorio completo →
                </StripeCheckoutButton>
                {!entidad.sinNotaHoras && (
                  <p className={styles.checkoutNote} style={{ marginTop: 12 }}>{avisoCorto(entidad)}<a href="#nota-horas" style={{ color: "#d8b33f", textDecoration: "none" }}>*</a></p>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled
                  style={{ ...ctaStyle, opacity: 0.55, cursor: "not-allowed" }}
                >
                  Quiero el Laboratorio completo →
                </button>
                <p className={styles.checkoutNote}>Maqueta: el pago con el código de la entidad se activará más adelante.</p>
              </>
            )}
          </div>
        </div>

        <div className={styles.heroVisual}>
          {entidad.videoPersonal && (
            <>
              <p className={styles.videoLabel}>Un mensaje de Jorge para {corto}</p>
              <div className={styles.heroVideo} style={{ marginBottom: 28 }}>
                <iframe
                  src={`https://iframe.mediadelivery.net/embed/${bunnyLibraryId}/${entidad.videoPersonal.id}?autoplay=false&preload=true&responsive=true&primaryColor=c9a84c&muted=false&loop=false&captions=false`}
                  title={entidad.videoPersonal.titulo}
                  loading="eager"
                  allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;"
                  allowFullScreen
                />
              </div>
            </>
          )}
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
            <div><strong>+ 45 min</strong><span>clase individual conmigo</span></div>
          </div>
          <ClaseIndividualAviso compacto style={{ marginTop: 20 }} />
          <p style={{ margin: "14px 0 0", textAlign: "center", fontSize: 14 }}>
            <Link href={`/cursos/${CURSO}/temario`} style={{ color: "#d8b33f" }}>Ver el temario detallado →</Link>
          </p>
        </div>
      </section>

      <section className={styles.bio}>
        <FotosCarrusel nombre="Jorge Lorenzo" fotos={[...(entidad.fotosExtra ?? []), fotoScariolo]} />
        <div className={styles.bioCopy}>
          <p className={styles.sectionLabel}>EL ENTRENADOR DETRÁS DEL LABORATORIO</p>
          <h2>Hola, soy Jorge Lorenzo.</h2>
          <p>Empecé a entrenar con 16 años. Nunca lo dejé. En 2025 cerré una etapa de casi una década como asistente de la Selección Española: dos Mundiales, dos Juegos Olímpicos, dos Eurobasket.</p>
          <p>El Laboratorio recoge lo que compartí con entrenadores la temporada pasada, para que lo apliques en tu pista. Con esta colaboración, los miembros de {corto} lo tienen en condiciones especiales.</p>
          <div className={styles.palmares}>
            {[...(entidad.palmaresExtra ?? []), ...palmares].map((item) => <div key={item.title}><span aria-hidden="true">{item.icon}</span><p><strong>{item.title}</strong><br />{item.sub}</p></div>)}
          </div>
        </div>
      </section>

      <section className={styles.proof}>
        <p className={styles.sectionLabel} style={{ textAlign: "center" }}>{(entidad.tipo ?? "ENTIDAD").toUpperCase()} COLABORADORA</p>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 32, textAlign: "center" }}>
          {entidad.logo && (
            <span style={entidad.logoSinFondo ? { display: "inline-flex" } : { background: "#fff", borderRadius: 12, padding: "14px 22px", display: "inline-flex" }}>
              <Image src={entidad.logo} alt={`Logo de ${entidad.nombre}`} width={320} height={214} style={{ height: 140, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
            </span>
          )}
          <div style={{ maxWidth: 640 }}>
            <h2 style={{ fontSize: "clamp(32px, 4vw, 52px)" }}>Una colaboración<br />con {corto}.</h2>
            <p style={{ margin: "18px 0 0", color: "#aaa69d", fontSize: 17, lineHeight: 1.5 }}>
              {entidad.dato ?? entidad.descripcion ?? `${entidad.nombre} ofrece esta formación a sus miembros en condiciones especiales.`}
              {entidad.web && (
                <>
                  {" "}
                  <a href={entidad.web} target="_blank" rel="noopener noreferrer" style={{ color: "#d8b33f", fontSize: 14, whiteSpace: "nowrap" }}>Web →</a>
                </>
              )}
            </p>
          </div>
        </div>
        {entidad.mensaje && (
          <blockquote style={{ margin: "36px 0 0", padding: "24px 28px", borderLeft: "3px solid #d8b33f", background: "rgba(216,179,63,0.06)", borderRadius: 8 }}>
            <p style={{ margin: 0, fontSize: 19, lineHeight: 1.55 }}>«{entidad.mensaje.texto}»</p>
            <footer style={{ marginTop: 14, fontSize: 13, fontWeight: 800, letterSpacing: "0.08em", color: "#d8b33f" }}>{entidad.mensaje.firma}</footer>
          </blockquote>
        )}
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
                {c.videos.filter((v) => v.charla).map((v) => <p className={styles.moduleTalk} key={v.titulo}>🎓 {v.titulo}</p>)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.finalCta}>
        <p className={styles.sectionLabel}>CONDICIÓN PARA MIEMBROS DE {corto.toUpperCase()} · HASTA EL {COLABORACION_HASTA.toUpperCase()}</p>
        <h2>El Laboratorio completo.<br /><em>{PRECIO_ENTIDAD}.</em></h2>
        {pagoActivo && (
          <div style={{ width: "min(100%, 460px)", marginBottom: 20 }}>
            <StripeCheckoutButton priceId={course!.stripe_price_id} promotionCode={entidad.codigo} metadata={checkoutMetadata} style={ctaStyle}>
              Quiero el Laboratorio completo →
            </StripeCheckoutButton>
            {!entidad.sinNotaHoras && <p id="nota-horas" className={styles.checkoutNote} style={{ marginTop: 12 }}>* {notaHoras(entidad)}</p>}
          </div>
        )}
        <p className={styles.checkoutNote}>
          ¿Dudas? Escribe a <a href="mailto:info@jorgelorenzo.coach" style={{ color: "#d8b33f" }}>info@jorgelorenzo.coach</a>
        </p>
      </section>

      <WhatsAppFlotante mensaje={`Hola Jorge, soy de ${corto} y tengo una duda sobre el Laboratorio del Entrenador`} />
      <Footer />
    </main>
  );
}
