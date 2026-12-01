import { requireAdmin } from "@/lib/admin-guard";
import DirectosManager, { type DirectLesson, type LiveClass } from "./DirectosManager";

export const dynamic = "force-dynamic";

export default async function AdminDirectos() {
  const { admin } = await requireAdmin();
  const [{ data: courses }, { data: modules }, { data: lessons }, { data: schedules }] = await Promise.all([
    admin.from("cursos").select("id, titulo, slug").order("titulo"),
    admin.from("modulos").select("id, curso_id, titulo, orden").order("orden"),
    admin.from("lecciones_curso").select("id, modulo_id, titulo, orden").order("orden"),
    admin.from("lecciones_directo").select("leccion_id, fecha_inicio, duracion_minutos, acceso_previo_minutos, estado").order("fecha_inicio"),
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

  return <DirectosManager lessons={directLessons} initialClasses={liveClasses} />;
}
