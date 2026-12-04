import MentoringBooking from "./MentoringBooking";
import { createAdminClient } from "@/lib/supabase-admin";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function MentoringPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const { data: service } = await admin.from("mentoria_servicios").select("slug, titulo, descripcion, duracion_minutos, acceso, precio_cents, stripe_price_id, imagen_url, imagen_alt").eq("slug", slug).eq("activo", true).maybeSingle();
  if (!service) notFound();
  return <MentoringBooking service={service} />;
}
