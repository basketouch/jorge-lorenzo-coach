// Certificado de formación completada de El Laboratorio del Entrenador.
// Lo emite la web cuando el registro de visionado (tabla `progreso`) confirma que el alumno ha visto
// todos los vídeos. Las horas de la sesión de cierre solo cuentan si Jorge ha marcado la reserva como «realizada».

import type { SupabaseClient } from "@supabase/supabase-js";

/** Duración oficial del contenido en vídeo (catálogo académico): 23 h 24 min. Las lecciones no guardan su duración en la base de datos. */
export const MINUTOS_VIDEO_LABORATORIO = 23 * 60 + 24;
/** Clase individual de cierre: forma parte del curso, así que el total del certificado la incluye siempre. */
export const MINUTOS_CLASE_CIERRE = 45;
/** Porcentaje mínimo visto de cada vídeo para darlo por visto. */
export const UMBRAL_VISIONADO = 90;

export type SesionCierre = { servicioSlug: string; titulo: string; duracionMinutos: number };

export type EstadoCertificado = {
  leccionesTotal: number;
  leccionesVistas: number;
  elegible: boolean;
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

export async function estadoCertificado(admin: SupabaseClient, userId: string, cursoId: number): Promise<EstadoCertificado> {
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
      .select("id, slug, titulo, duracion_minutos")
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
  const leccionesVistas = leccionIds.filter((id) => vistas.has(id)).length;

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
    leccionesTotal: leccionIds.length,
    leccionesVistas,
    elegible: leccionIds.length > 0 && leccionesVistas === leccionIds.length,
    sesion: servicio ? { servicioSlug: servicio.slug, titulo: servicio.titulo, duracionMinutos: servicio.duracion_minutos } : null,
    minutosSesion,
    reservaPendiente,
    certificado: cert
      ? { codigo: cert.codigo, nombre: cert.nombre, minutosVideo: cert.minutos_video, minutosSesion: cert.minutos_sesion, revocado: cert.revocado }
      : null,
  };
}

/** Texto del certificado: lo comparten la página pública y el PDF para que digan siempre lo mismo. */
export function textoCertificado(minutosVideo: number) {
  const total = minutosVideo + MINUTOS_CLASE_CIERRE;
  return {
    curso: "El Laboratorio del Entrenador 25/26",
    descripcion: "formación online de baloncesto sobre defensa, ataque, planificación de entrenamientos y scouting.",
    totalLabel: formatMinutos(total),
    modalidad: "online, en vídeo bajo demanda",
    /** La clase forma parte del curso (descripción del programa), no se afirma que la persona la haya hecho. */
    clase: `${formatMinutos(MINUTOS_CLASE_CIERRE)} con el autor, por videollamada`,
    emite: "Jorge Lorenzo · jorgelorenzo.coach",
  };
}
