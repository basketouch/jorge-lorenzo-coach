import SiteNav from "@/components/SiteNav";
import { createAdminClient } from "@/lib/supabase-admin";
import type { Metadata } from "next";
import Link from "next/link";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mentorías | Jorge Lorenzo",
  description: "Reserva una mentoría individual con Jorge Lorenzo y encuentra el formato que mejor encaja contigo.",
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
};

const SERVICE_TOPICS: Record<string, string[]> = {
  "mentoria-entrenadores": [
    "Ajustes y dudas en defensa",
    "Cómo generar ventajas en ataque",
    "Scouting y preparación de partidos",
    "Diseño de entrenamientos y tareas",
    "Gestión de equipo, roles y comunicación",
  ],
};

function priceLabel(service: MentoringService) {
  if (!service.precio_cents) return "Sin coste";
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(service.precio_cents / 100);
}

export default async function MentoringIndexPage() {
  const admin = createAdminClient();
  const { data } = await admin
    .from("mentoria_servicios")
    .select("id, slug, titulo, descripcion, duracion_minutos, acceso, precio_cents, stripe_price_id")
    .eq("activo", true)
    .order("created_at", { ascending: false });
  const services = (data ?? []) as MentoringService[];

  return (
    <main className={styles.page}>
      <SiteNav />
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Sesiones individuales · hora de Madrid</p>
          <h1>Una conversación útil para tu próximo paso como entrenador.</h1>
          <p className={styles.intro}>
            Elige el formato que necesitas, encuentra un hueco y reserva directamente. Recibirás la confirmación y el acceso a la sesión por email.
          </p>
          <div className={styles.assurance}>
            <span>Campeón del Mundo · China 2019</span>
            <span>•</span>
            <span>Selección Española 2017–2025</span>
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
            {services.map((service, index) => {
              const topics = SERVICE_TOPICS[service.slug] ?? [];

              return (
                <article key={service.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <span className={styles.cardNumber}>0{index + 1}</span>
                    <span className={styles.access}>{service.acceso === "alumnos" ? "Para alumnos" : "Abierta"}</span>
                  </div>
                  <div>
                    <h3>{service.titulo}</h3>
                    <p>{topics.length ? "Una sesión para bajar a tierra un reto real de tu equipo." : service.descripcion || "Elige el horario que mejor te encaje y reserva tu sesión."}</p>
                    {topics.length > 0 && (
                      <div className={styles.topicBlock}>
                        <p className={styles.topicLabel}>¿Qué podemos trabajar?</p>
                        <ul>
                          {topics.map((topic) => <li key={topic}>{topic}</li>)}
                        </ul>
                        <p className={styles.topicClose}>Trae una situación real de tu equipo y la trabajamos juntos.</p>
                      </div>
                    )}
                  </div>
                  {service.slug === "mentoria-entrenadores" && (
                    <div className={styles.cardVisual} role="img" aria-label="Jorge Lorenzo impartiendo una formación de baloncesto" />
                  )}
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
