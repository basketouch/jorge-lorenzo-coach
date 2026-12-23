import type { Programa } from "./edicion-directos";
import { scouting } from "./scouting-edicion";
import { SESIONES_SCOUTING, seguimiento } from "./scouting-seguimiento";
export { SESIONES_SCOUTING };
export const MINUTOS_SCOUTING = scouting.sesiones.reduce((total,s) => total+s.minutos,0);
import type { SupabaseClient } from "@supabase/supabase-js";

/** Duración oficial del contenido en vídeo (catálogo académico): 23 h 24 min. Las lecciones no guardan su duración en la base de datos. */
export const MINUTOS_VIDEO_LABORATORIO = 23 * 60 + 24;
/** Clase individual de cierre: forma parte del curso, así que el total del certificado la incluye siempre. */
export const MINUTOS_CLASE_CIERRE = 45;
/** Porcentaje mínimo visto de cada vídeo para darlo por visto. */
export const UMBRAL_VISIONADO = 90;

export type SesionCierre = { portada: string | null; servicioSlug: string; titulo: string; duracionMinutos: number };

export type EstadoCertificado = {
  leccionesTotal: number;
  leccionesVistas: number;
  elegible: boolean;
  abierto:boolean;
  /** Servicio gratuito para alumnos que completa las horas (si existe y está activo). */
  sesion: SesionCierre | null;
  /** Minutos de sesión de cierre ya realizada (reserva marcada como «realizada»). */
  minutosSesion: number;
  /** Reserva pendiente de realizar, para mostrarla en el panel. */
  reservaPendiente: { fechaInicio: string } | null;
  certificado: {
    codigo: string;
    nombre: string;
    minutosVideo: number;
    minutosSesion: number;
    revocado: boolean;
  } | null;
};

/** 1404 → '23 h 24 min'; 1449 → '24 h 09 min'; 45 → '45 min' */
export function formatMinutos(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

export async function estadoCertificado(admin: SupabaseClient, userId: string, cursoId: number, edicion?:Programa|null): Promise<EstadoCertificado> {
  const { data: modulos } = await admin
    .from("modulos")
    .select("id, lecciones_curso(id, video_id)")
    .eq("curso_id", cursoId);

  const leccionIds = (modulos ?? [])
    .flatMap((m) => (m.lecciones_curso ?? []) as { id: number; video_id: string | null }[])
    .filter((l) => l.video_id)
    .map((l) => l.id);

  const [{ data: progreso }, { data: servicio }, { data: cert }] = await Promise.all([
    leccionIds.length
      ? admin.from("progreso").select("leccion_id, porcentaje_max, completada").eq("user_id", userId).in("leccion_id", leccionIds)
      : Promise.resolve({ data: [] as { leccion_id: number; porcentaje_max: number | null; completada: boolean | null }[] }),
    admin
      .from("mentoria_servicios")
      .select("id, slug, titulo, duracion_minutos, imagen_url")
      .eq("curso_id", cursoId)
      .eq("acceso", "alumnos")
      .eq("activo", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin.from("certificados").select("codigo, nombre, minutos_video, minutos_sesion, revocado").eq("user_id", userId).eq("curso_id", cursoId).maybeSingle(),
  ]);

  const vistas = new Set(
    (progreso ?? []).filter((p) => (p.porcentaje_max ?? 0) >= UMBRAL_VISIONADO).map((p) => p.leccion_id),
  );
  const requeridas = edicion?.sesiones.map(s=>s.id) ?? (cursoId === scouting.cursoId ? SESIONES_SCOUTING : leccionIds);
  let abierto=true;
  if (edicion || cursoId === scouting.cursoId) {
    vistas.clear();
    const control=await seguimiento(admin,[userId],false,edicion??scouting);
    abierto=control.abierto;
    for(const id of requeridas) if(control.estado(userId,id).completa) vistas.add(id);
  }
  const leccionesVistas = requeridas.filter((id) => vistas.has(id)).length;

  let minutosSesion = 0;
  let reservaPendiente: EstadoCertificado["reservaPendiente"] = null;
  if (servicio) {
    const { data: reservas } = await admin
      .from("mentoria_reservas")
      .select("estado, fecha_inicio")
      .eq("usuario_id", userId)
      .eq("servicio_id", servicio.id)
      .in("estado", ["realizada", "confirmada"])
      .order("fecha_inicio", { ascending: true });
    if ((reservas ?? []).some((r) => r.estado === "realizada")) minutosSesion = servicio.duracion_minutos;
    else {
      const proxima = (reservas ?? []).find((r) => r.estado === "confirmada" && new Date(r.fecha_inicio) > new Date());
      if (proxima) reservaPendiente = { fechaInicio: proxima.fecha_inicio };
    }
  }

  return {
    leccionesTotal: requeridas.length,
    leccionesVistas,
    abierto,
    elegible: abierto && requeridas.length > 0 && leccionesVistas === requeridas.length,
    sesion: servicio ? { portada: servicio.imagen_url, servicioSlug: servicio.slug, titulo: servicio.titulo, duracionMinutos: servicio.duracion_minutos } : null,
    minutosSesion,
    reservaPendiente,
    certificado: cert
      ? { codigo: cert.codigo, nombre: cert.nombre, minutosVideo: cert.minutos_video, minutosSesion: cert.minutos_sesion, revocado: cert.revocado }
      : null,
  };
}

/** Texto del certificado: lo comparten la página pública y el PDF para que digan siempre lo mismo. */
export type Ficha = {nombre:string; sesiones:number};
export function textoCertificado(minutosVideo: number, cursoId?: number, ficha?:Ficha|null) {
  if(ficha) return {
    curso:ficha.nombre, encabezado:"ha completado", descripcion:"curso de formación en baloncesto.",
    contenido:ficha.sesiones+(ficha.sesiones===1?" sesión":" sesiones"),
    totalLabel:formatMinutos(minutosVideo),modalidad:"online en directo y grabaciones",
    clase:"",emite:"Jorge Lorenzo · jorgelorenzo.coach"
  };
  if (cursoId === scouting.cursoId) return {
    curso: "Scouting de baloncesto: del análisis al plan de partido",
    encabezado: "ha completado las tres sesiones de",
    descripcion: "primera edición. El programa incluye una clase individual a elegir.",
    contenido: "3 sesiones + 1 individual",
    totalLabel: formatMinutos(MINUTOS_SCOUTING + MINUTOS_CLASE_CIERRE),
    modalidad: "online en directo y grabaciones",
    clase: "45 min por videollamada con Jorge Lorenzo",
    emite: "Jorge Lorenzo · jorgelorenzo.coach",
  };
  const total = minutosVideo + MINUTOS_CLASE_CIERRE;
  return {
    encabezado: "ha completado todos los vídeos de", contenido: "52 vídeos · 9 capítulos",
    curso: "El Laboratorio del Entrenador 25/26",
    descripcion: "formación online de baloncesto sobre defensa, ataque, planificación de entrenamientos y scouting.",
    totalLabel: formatMinutos(total),
    modalidad: "online, en vídeo bajo demanda",
    /** La clase forma parte del curso (descripción del programa), no se afirma que la persona la haya hecho. */
    clase: `${formatMinutos(MINUTOS_CLASE_CIERRE)} con el autor, por videollamada`,
    emite: "Jorge Lorenzo · jorgelorenzo.coach",
  };
}
