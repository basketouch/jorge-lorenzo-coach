import MentoringBooking from "./MentoringBooking";
import { createAdminClient } from "@/lib/supabase-admin";
import { createClient } from "@/lib/supabase-server";
import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";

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

  // Con la sesión iniciada ya sabemos quién es: no se le pide de nuevo el email.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (service.acceso === "alumnos" && !user) redirect(`/login?redirect=${encodeURIComponent(`/mentoria/${slug}`)}`);
  let usuario: { email: string; nombre: string } | null = null;
  if (user?.email) {
    const { data: perfil } = await admin.from("usuarios").select("nombre, apellido").eq("id", user.id).maybeSingle();
    const desdeRegistro = [user.user_metadata?.nombre, user.user_metadata?.apellido].filter((v): v is string => typeof v === "string" && v.trim().length > 0).join(" ");
    const nombre = perfil?.nombre ? `${perfil.nombre}${perfil.apellido ? ` ${perfil.apellido}` : ""}` : desdeRegistro;
    usuario = { email: user.email.toLowerCase(), nombre };
  }
  return <MentoringBooking service={service} usuario={usuario} />;
}
