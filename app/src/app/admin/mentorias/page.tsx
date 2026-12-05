import { requireAdmin } from "@/lib/admin-guard";
import MentoriasManager from "./MentoriasManager";

export const dynamic = "force-dynamic";

export default async function AdminMentoriasPage() {
  const { admin } = await requireAdmin();
  const [{ data: services }, { data: availability }, { data: courses }, { data: reservations }, { data: blocks }] = await Promise.all([
    admin.from("mentoria_servicios").select("*").order("orden").order("created_at"),
    admin.from("mentoria_agenda_disponibilidad").select("dia_semana, hora_inicio, hora_fin, activo").order("dia_semana").order("hora_inicio"),
    admin.from("cursos").select("id, titulo").order("titulo"),
    admin.from("mentoria_reservas").select("id, servicio_id, nombre, email, fecha_inicio, fecha_fin, estado, mensaje").order("fecha_inicio").limit(80),
    admin.from("mentoria_bloqueos").select("id, inicio, fin, motivo").gte("fin", new Date().toISOString()).order("inicio"),
  ]);
  return <MentoriasManager services={services ?? []} availability={availability ?? []} courses={courses ?? []} reservations={reservations ?? []} blocks={blocks ?? []} />;
}
