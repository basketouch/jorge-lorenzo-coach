import { requireAdmin } from "@/lib/admin-guard";
import DirectosManager, { type DirectLesson, type LiveClass } from "./DirectosManager";
import { type OpenRoom } from "./OpenRoomsManager";

export const dynamic = "force-dynamic";

export default async function AdminDirectos() {
  const { admin } = await requireAdmin();
  const [{ data: courses }, { data: modules }, { data: lessons }, { data: schedules, error: schedulesError }, { data: openRooms }] = await Promise.all([
    admin.from("cursos").select("id, titulo, slug").order("titulo"),
    admin.from("modulos").select("id, curso_id, titulo, orden").order("orden"),
    admin.from("lecciones_curso").select("id, modulo_id, titulo, orden").order("orden"),
    admin.from("lecciones_directo").select("leccion_id, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado").order("fecha_inicio"),
    admin.from("directos_abiertos").select("id, slug, titulo, descripcion, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado, created_at, updated_at").order("created_at", { ascending: false }),
  ]);

  const courseById = new Map((courses ?? []).map((course) => [course.id, course]));
  const moduleById = new Map((modules ?? []).map((courseModule) => [courseModule.id, courseModule]));
  const directLessons: DirectLesson[] = (lessons ?? []).flatMap((lesson) => {
    const courseModule = moduleById.get(lesson.modulo_id);
    const course = courseModule ? courseById.get(courseModule.curso_id) : undefined;
    return courseModule && course ? [{ id: lesson.id, title: lesson.titulo, moduleTitle: courseModule.titulo, courseTitle: course.titulo, courseSlug: course.slug }] : [];
  });
  const lessonById = new Map(directLessons.map((lesson) => [lesson.id, lesson]));
  const liveClasses: LiveClass[] = (schedules ?? []).flatMap((schedule) => {
    const lesson = lessonById.get(schedule.leccion_id);
    return lesson ? [{ ...schedule, lesson }] : [];
  });

  return <DirectosManager lessons={directLessons} initialClasses={liveClasses} initialOpenRooms={(openRooms ?? []) as OpenRoom[]} scheduleReady={!schedulesError} dailyConfigured={process.env.DAILY_CLASSROOM_ENABLED === "true" && Boolean(process.env.DAILY_API_KEY)} />;
}
