// Informe de visionado por alumno (panel de administración).
// Los datos salen de la tabla `progreso` (ver supabase_registro_visionado.sql) y del temario del curso.
// Es un registro de lo que informó el reproductor; no certifica ni acredita nada.

import type { SupabaseClient } from "@supabase/supabase-js";

export type ProgresoVisionado = {
  user_id?: string;
  leccion_id: number;
  completada: boolean | null;
  completada_en: string | null;
  porcentaje_max: number | null;
  segundos_vistos: number | null;
  duracion_s: number | null;
  primera_vista_en: string | null;
  ultima_vista_en: string | null;
};

export type LeccionTemario = {
  id: number;
  titulo: string;
  orden: number;
  duracion: string | null;
  video_id: string | null;
  moduloTitulo: string;
  moduloOrden: number;
  moduloId: number;
};

export type FilaInforme = {
  leccionId: number;
  modulo: string;
  titulo: string;
  duracionS: number | null;
  porcentajeMax: number;
  segundosVistos: number;
  /** Reproducción contada como mucho hasta la duración del vídeo (las repeticiones no suman horas). */
  segundosComputables: number;
  completada: boolean;
  completadaEn: string | null;
  primeraVista: string | null;
  ultimaVista: string | null;
};

export type TotalesInforme = {
  leccionesTotal: number;
  leccionesVistas: number;
  leccionesCompletadas: number;
  leccionesAl90: number;
  duracionTotalS: number;
  segundosComputables: number;
};

export const COLUMNAS_PROGRESO =
  "user_id, leccion_id, completada, completada_en, porcentaje_max, segundos_vistos, duracion_s, primera_vista_en, ultima_vista_en";

/** '12:34' → 754, '1:02:03' → 3723. Devuelve null si no se entiende. */
export function parseDuracion(texto: string | null | undefined): number | null {
  if (!texto) return null;
  const partes = texto.trim().split(":").map((p) => Number(p));
  if (partes.length < 2 || partes.length > 3 || partes.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return partes.reduce((acc, n) => acc * 60 + n, 0);
}

/** 8460 → '2 h 21 min' */
export function formatDuracion(segundos: number): string {
  const min = Math.round(segundos / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

export function construirFilas(lecciones: LeccionTemario[], progreso: ProgresoVisionado[]): FilaInforme[] {
  const porLeccion = new Map(progreso.map((p) => [p.leccion_id, p]));
  return [...lecciones]
    .filter((l) => l.video_id)
    .sort((a, b) => a.moduloOrden - b.moduloOrden || a.orden - b.orden)
    .map((l) => {
      const p = porLeccion.get(l.id);
      const duracionS = parseDuracion(l.duracion) ?? p?.duracion_s ?? null;
      const segundosVistos = p?.segundos_vistos ?? 0;
      return {
        leccionId: l.id,
        modulo: l.moduloTitulo,
        titulo: l.titulo,
        duracionS,
        porcentajeMax: p?.porcentaje_max ?? 0,
        segundosVistos,
        segundosComputables: duracionS ? Math.min(segundosVistos, duracionS) : segundosVistos,
        completada: !!p?.completada,
        completadaEn: p?.completada_en ?? null,
        primeraVista: p?.primera_vista_en ?? null,
        ultimaVista: p?.ultima_vista_en ?? null,
      };
    });
}

export function totalesInforme(filas: FilaInforme[]): TotalesInforme {
  return {
    leccionesTotal: filas.length,
    leccionesVistas: filas.filter((f) => f.segundosVistos > 0 || f.porcentajeMax > 0).length,
    leccionesCompletadas: filas.filter((f) => f.completada).length,
    leccionesAl90: filas.filter((f) => f.porcentajeMax >= 90).length,
    duracionTotalS: filas.reduce((acc, f) => acc + (f.duracionS ?? 0), 0),
    segundosComputables: filas.reduce((acc, f) => acc + f.segundosComputables, 0),
  };
}

export function formatFechaHora(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("es-ES", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid",
  });
}

function celda(valor: string | number): string {
  let texto = String(valor);
  // Evita que una hoja de cálculo interprete un título como fórmula.
  if (/^[=+\-@]/.test(texto)) texto = `'${texto}`;
  return `"${texto.replace(/"/g, '""')}"`;
}

export function filasACsv(filas: FilaInforme[]): string {
  const cabecera = [
    "Módulo", "Lección", "Duración del vídeo (min)", "% máximo visto", "Tiempo reproducido (min)",
    "Completada", "Fecha de completada", "Primera visualización", "Última visualización",
  ];
  const min = (s: number | null) => (s === null ? "" : (s / 60).toFixed(1).replace(".", ","));
  const cuerpo = filas.map((f) => [
    f.modulo, f.titulo, min(f.duracionS), f.porcentajeMax, min(f.segundosVistos),
    f.completada ? "Sí" : "No",
    f.completada ? formatFechaHora(f.completadaEn) || "sin fecha" : "",
    formatFechaHora(f.primeraVista), formatFechaHora(f.ultimaVista),
  ]);
  // BOM para que Excel abra bien los acentos.
  return "﻿" + [cabecera, ...cuerpo].map((fila) => fila.map(celda).join(";")).join("\r\n");
}

type CursoConTemario = {
  id: number;
  slug: string;
  titulo: string;
  modulos: {
    id: number;
    titulo: string;
    orden: number;
    lecciones_curso: { id: number; titulo: string; orden: number; duracion: string | null; video_id: string | null }[];
  }[];
};

export type InformeCurso = { cursoId: number; slug: string; titulo: string; filas: FilaInforme[]; totales: TotalesInforme };

/** Temario con vídeo de cada curso, para cruzarlo con el progreso de uno o varios alumnos. */
export async function cargarTemario(admin: SupabaseClient): Promise<{ cursos: { id: number; slug: string; titulo: string; lecciones: LeccionTemario[] }[]; error: string | null }> {
  const { data, error } = await admin
    .from("cursos")
    .select("id, slug, titulo, modulos(id, titulo, orden, lecciones_curso(id, titulo, orden, duracion, video_id))")
    .order("id");
  const cursos = ((data ?? []) as unknown as CursoConTemario[]).map((c) => ({
    id: c.id,
    slug: c.slug,
    titulo: c.titulo,
    lecciones: (c.modulos ?? []).flatMap((m) =>
      (m.lecciones_curso ?? []).map((l) => ({ ...l, moduloTitulo: m.titulo, moduloOrden: m.orden, moduloId: m.id }))
    ),
  }));
  return { cursos, error: error?.message ?? null };
}

/** Informe de un alumno. Si la migración de visionado no está aplicada, devuelve `error` y cursos vacíos. */
export async function cargarInformeAlumno(admin: SupabaseClient, userId: string): Promise<{ cursos: InformeCurso[]; error: string | null }> {
  const [temario, { data: progreso, error }, { data: compras }, { data: accesosModulo }] = await Promise.all([
    cargarTemario(admin),
    admin.from("progreso").select(COLUMNAS_PROGRESO).eq("user_id", userId),
    admin.from("compras").select("curso_id").eq("user_id", userId),
    admin.from("accesos_modulo").select("modulo_id").eq("user_id", userId),
  ]);
  if (error) return { cursos: [], error: error.message };
  const rows = (progreso ?? []) as ProgresoVisionado[];
  // Solo lo que el alumno tiene contratado: cursos comprados completos y, si no, los módulos con acceso individual.
  const cursosComprados = new Set((compras ?? []).map((c) => c.curso_id));
  const modulosConAcceso = new Set((accesosModulo ?? []).map((a) => a.modulo_id));
  const cursos = temario.cursos
    .map((c) => {
      const lecciones = cursosComprados.has(c.id) ? c.lecciones : c.lecciones.filter((l) => modulosConAcceso.has(l.moduloId));
      const filas = construirFilas(lecciones, rows);
      return { cursoId: c.id, slug: c.slug, titulo: c.titulo, filas, totales: totalesInforme(filas) };
    })
    .filter((c) => c.filas.length > 0);
  return { cursos, error: temario.error };
}
