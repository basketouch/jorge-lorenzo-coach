import { requireAdmin } from "@/lib/admin-guard";
import MentoriasManager from "./MentoriasManager";

export const dynamic = "force-dynamic";

export default async function AdminMentoriasPage() {
  const { admin } = await requireAdmin();
  const [{ data: services }, { data: availability }, { data: courses }, { data: reservations }] = await Promise.all([
    admin.from("mentoria_servicios").select("*").order("created_at", { ascending: false }),
    admin.from("mentoria_disponibilidad").select("servicio_id, dia_semana, hora_inicio, hora_fin, activo"),
    admin.from("cursos").select("id, titulo").order("titulo"),
    admin.from("mentoria_reservas").select("id, servicio_id, nombre, email, fecha_inicio, fecha_fin, estado, mensaje").order("fecha_inicio").limit(80),
  ]);
  return <MentoriasManager services={services ?? []} availability={availability ?? []} courses={courses ?? []} reservations={reservations ?? []} />;
}
