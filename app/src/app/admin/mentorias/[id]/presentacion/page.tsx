import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-guard";
import PresentationEditor from "./PresentationEditor";

export const dynamic = "force-dynamic";

export default async function PresentationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { admin } = await requireAdmin();
  const { data: service } = await admin.from("mentoria_servicios").select("id, titulo, descripcion, imagen_url, imagen_alt, temas_titulo, temas, temas_cierre").eq("id", id).maybeSingle();
  if (!service) notFound();
  return <PresentationEditor service={service} />;
}
