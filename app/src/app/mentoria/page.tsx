import SiteNav from "@/components/SiteNav";
import { createAdminClient } from "@/lib/supabase-admin";
import type { Metadata } from "next";
import Link from "next/link";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mentorías | Jorge Lorenzo",
  description: "Reserva una mentoría individual con Jorge Lorenzo y encuentra el formato que mejor encaja contigo.",
  openGraph: {
    title: "Mentorías online | Jorge Lorenzo",
    description: "Una sesión individual para entrenadores y jugadores que quieren dar el siguiente paso en pista.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Mentorías online | Jorge Lorenzo",
    description: "Una sesión individual para entrenadores y jugadores que quieren dar el siguiente paso en pista.",
  },
};

type MentoringService = {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  duracion_minutos: number;
  acceso: "publico" | "alumnos";
  precio_cents: number | null;
  stripe_price_id: string | null;
  imagen_url: string | null;
  imagen_alt: string | null;
  temas_titulo: string | null;
  temas: string[] | null;
  temas_cierre: string | null;
  orden: number;
};

function priceLabel(service: MentoringService) {
  if (!service.precio_cents) return "Sin coste";
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(service.precio_cents / 100);
}

export default async function MentoringIndexPage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("mentoria_servicios")
    .select("id, slug, titulo, descripcion, duracion_minutos, acceso, precio_cents, stripe_price_id, imagen_url, imagen_alt, temas_titulo, temas, temas_cierre, orden")
    .eq("activo", true)
    .order("orden")
    .order("created_at");
  const services = (data ?? []) as MentoringService[];

  return (
    <main className={styles.page}>
      <SiteNav />
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Sesiones individuales · online</p>
          <h1>Una sesión para dar el siguiente paso en pista.</h1>
          <p className={styles.intro}>
            Elige la mentoría que encaja contigo, reserva tu horario y recibe por email todo lo necesario para prepararla con calma.
          </p>
          <div className={styles.assurance}>
            <span>Para entrenadores y jugadores</span>
            <span>•</span>
            <span>Hora de Madrid</span>
          </div>
        </div>
        <div className={styles.heroImage} role="img" aria-label="Jorge Lorenzo con el trofeo de campeón del mundo de baloncesto">
          <span>Mentorías de Jorge Lorenzo</span>
        </div>
      </section>

      <section className={styles.catalogue} aria-labelledby="services-heading">
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.eyebrow}>Servicios disponibles</p>
            <h2 id="services-heading">Elige cómo quieres trabajar.</h2>
          </div>
          <p>Reserva sin crear una cuenta. Si necesitas modificar una cita, podrás hacerlo respondiendo a tu email de confirmación.</p>
        </div>

        {services.length ? (
          <div className={styles.cards}>
            {services.slice(0, 2).map((service, index) => {
              const topics = Array.isArray(service.temas) ? service.temas.filter((topic) => typeof topic === "string") : [];

              return (
                <article key={service.id} className={`${styles.card} ${service.imagen_url ? styles.hasVisual : ""}`}>
                  <div className={styles.cardTop}>
                    <span className={styles.cardNumber}>0{index + 1}</span>
                    <span className={styles.access}>{service.acceso === "alumnos" ? "Para alumnos" : "Abierta"}</span>
                  </div>
                  <div className={styles.cardBody}>
                    <div className={styles.cardCopy}>
                      <h3>{service.titulo}</h3>
                      <p>{service.descripcion || "Elige el horario que mejor te encaje y reserva tu sesión."}</p>
                      {topics.length > 0 && (
                        <>
                        <div className={styles.topicLayout}>
                          <div className={styles.topicBlock}>
                            <p className={styles.topicLabel}>{service.temas_titulo || "¿Qué podemos trabajar?"}</p>
                            <ul>
                              {topics.map((topic) => <li key={topic}>{topic}</li>)}
                            </ul>
                          </div>
                          {service.imagen_url && (
                            <div className={styles.cardVisual} role="img" aria-label={service.imagen_alt || service.titulo} style={{ backgroundImage: `linear-gradient(180deg, transparent 40%, rgba(12, 13, 15, .28) 100%), url("${service.imagen_url}")` }} />
                          )}
                        </div>
                        {service.temas_cierre && <p className={styles.topicClose}>{service.temas_cierre}</p>}
                        </>
                      )}
                    </div>
                  </div>
                  <div className={styles.cardFooter}>
                    <div className={styles.meta}>
                      <span className={styles.metaLabel}>Sesión individual</span>
                      <span className={styles.duration}>{service.duracion_minutos} min</span>
                      <span className={styles.price}>{priceLabel(service)}</span>
                    </div>
                    <div className={styles.reserveArea}>
                      <p>Elige fecha y hora</p>
                      <Link href={`/mentoria/${service.slug}`} className={styles.reserve}>Ver disponibilidad <span>→</span></Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className={styles.empty}>
            <p className={styles.eyebrow}>Próximamente</p>
            <h2>Estamos preparando las próximas sesiones.</h2>
            <p>Vuelve pronto para consultar disponibilidad o escríbenos a <a href="mailto:info@jorgelorenzo.coach">info@jorgelorenzo.coach</a>.</p>
          </div>
        )}

        {services.length > 0 && (
          <details className={styles.packs}>
            <summary>
              <div>
                <p className={styles.packsEyebrow}>Para dar continuidad</p>
                <h3>Packs</h3>
                <p>Un proceso con varias sesiones para avanzar con más foco y seguimiento.</p>
              </div>
              <span className={styles.packsToggle}>Ver packs <span>+</span></span>
            </summary>
            <div className={styles.packGrid}>
              <article className={styles.pack}>
                <p className={styles.packLabel}>4 sesiones</p>
                <h4>Pack de continuidad</h4>
                <p>Cuatro sesiones online para trabajar un objetivo con tiempo entre cada encuentro. Aterrizamos el foco, revisamos avances y ajustamos el plan.</p>
                <span>4 sesiones de 60 min · seguimiento entre sesiones</span>
                <a href="mailto:info@jorgelorenzo.coach?subject=Información%20sobre%20el%20pack%20de%20continuidad">Solicitar información <b>→</b></a>
              </article>
              <article className={styles.pack}>
                <p className={styles.packLabel}>A medida</p>
                <h4>Acompañamiento de temporada</h4>
                <p>Para profundizar en los objetivos de un equipo o de un jugador durante varios meses, con una frecuencia adaptada a cada momento.</p>
                <span>Propuesta y ritmo de trabajo personalizados</span>
                <a href="mailto:info@jorgelorenzo.coach?subject=Información%20sobre%20el%20acompañamiento%20de%20temporada">Solicitar información <b>→</b></a>
              </article>
            </div>
          </details>
        )}
      </section>

      <section className={styles.process}>
        <p className={styles.eyebrow}>Así funciona</p>
        <ol>
          <li><strong>Elige tu formato.</strong><span>Consulta qué incluye cada mentoría y su disponibilidad.</span></li>
          <li><strong>Reserva tu horario.</strong><span>Completa tus datos; si la sesión es de pago, continúa de forma segura con Stripe.</span></li>
          <li><strong>Recibe todo por email.</strong><span>Te enviaremos confirmación, calendario, recordatorios y el acceso a la videollamada.</span></li>
        </ol>
      </section>
    </main>
  );
}
