import MentoringBooking from "./MentoringBooking";
import { createAdminClient } from "@/lib/supabase-admin";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

const shareMetadata = {
  "mentoria-entrenadores": {
    title: "Mentoría para entrenadores | Jorge Lorenzo",
    description: "Estrategia, scouting y diseño de entrenamiento para convertir una situación de tu equipo en una decisión clara.",
  },
  "mentoria-jugadores": {
    title: "Sesión de vídeo para jugadores | Jorge Lorenzo",
    description: "Analizamos vídeo de tus partidos para convertirlo en decisiones claras y aplicables en pista.",
  },
  "mentoria-profesionales": {
    title: "Mentoría para profesionales | Jorge Lorenzo",
    description: "Una conversación individual para ordenar retos, tomar decisiones con más criterio y avanzar en tu trabajo.",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const share = shareMetadata[slug as keyof typeof shareMetadata];
  if (!share) return {};

  return {
    title: share.title,
    description: share.description,
    openGraph: { title: share.title, description: share.description, type: "website" },
    twitter: { card: "summary_large_image", title: share.title, description: share.description },
  };
}

export default async function MentoringPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "mentoria-empresa") permanentRedirect("/mentoria/mentoria-profesionales");
  const admin = createAdminClient();
  const { data: service } = await admin.from("mentoria_servicios").select("slug, titulo, descripcion, duracion_minutos, acceso, precio_cents, stripe_price_id, imagen_url, imagen_alt, temas_titulo, temas, temas_cierre").eq("slug", slug).eq("activo", true).maybeSingle();
  if (!service) notFound();
  return <MentoringBooking service={service} />;
}
