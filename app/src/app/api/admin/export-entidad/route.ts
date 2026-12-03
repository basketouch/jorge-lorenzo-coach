import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { buscarEntidad } from "@/lib/entidad-origen";
import { cargarInformeAlumno, formatFechaHora, type TotalesInforme } from "@/lib/informe-visionado";

// CSV de una entidad: un alumno por fila, con su resumen de visionado.
// /api/admin/export-entidad?entidad=<slug>[&todos=1]
// Por defecto solo salen los alumnos a los que se les mostró el aviso en el pago (aviso_pago_en). Con todos=1
// salen también los asignados a mano, marcados con «No» en la columna «Informado al comprar».
export async function GET(req: NextRequest) {
  const { admin } = await requireAdmin();
  const entidad = buscarEntidad(req.nextUrl.searchParams.get("entidad"));
  if (!entidad) return NextResponse.json({ error: "Colaboración no encontrada" }, { status: 404 });
  const todos = req.nextUrl.searchParams.get("todos") === "1";

  const { data: vinculos, error } = await admin
    .from("usuario_entidad")
    .select("user_id, origen, aviso_pago_en, created_at")
    .eq("entidad", entidad.slug);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const seleccion = (vinculos ?? []).filter((v) => todos || v.aviso_pago_en);
  const ids = seleccion.map((v) => v.user_id);
  const { data: usuarios } = ids.length
    ? await admin.from("usuarios").select("id, nombre, apellido, email").in("id", ids)
    : { data: [] };
  const informes = await Promise.all(ids.map((id) => cargarInformeAlumno(admin, id)));

  const celda = (v: string | number) => {
    let t = String(v);
    if (/^[=+\-@]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const horas = (s: number) => (s / 3600).toFixed(1).replace(".", ",");

  const cabecera = [
    "Nombre", "Apellidos", "Email", "Origen", "Informado al comprar", "Fecha de alta en la colaboración",
    "Lecciones vistas", "Lecciones con ≥90 %", "Lecciones completadas", "Lecciones totales (con acceso)",
    "Horas reproducidas", "Horas de vídeo (con acceso)",
  ];
  const vacio: TotalesInforme = { leccionesTotal: 0, leccionesVistas: 0, leccionesCompletadas: 0, leccionesAl90: 0, duracionTotalS: 0, segundosComputables: 0 };
  const filas = seleccion.map((v, i) => {
    const u = usuarios?.find((x) => x.id === v.user_id);
    const t = informes[i].cursos.reduce<TotalesInforme>(
      (acc, c) => ({
        leccionesTotal: acc.leccionesTotal + c.totales.leccionesTotal,
        leccionesVistas: acc.leccionesVistas + c.totales.leccionesVistas,
        leccionesCompletadas: acc.leccionesCompletadas + c.totales.leccionesCompletadas,
        leccionesAl90: acc.leccionesAl90 + c.totales.leccionesAl90,
        duracionTotalS: acc.duracionTotalS + c.totales.duracionTotalS,
        segundosComputables: acc.segundosComputables + c.totales.segundosComputables,
      }),
      vacio
    );
    return [
      u?.nombre ?? "", u?.apellido ?? "", u?.email ?? "",
      v.origen === "compra" ? "Compra desde la página de la colaboración" : "Asignado manualmente",
      v.aviso_pago_en ? "Sí" : "No", formatFechaHora(v.created_at),
      t.leccionesVistas, t.leccionesAl90, t.leccionesCompletadas, t.leccionesTotal,
      horas(t.segundosComputables), horas(t.duracionTotalS),
    ];
  });

  const csv = "﻿" + [cabecera, ...filas].map((f) => f.map(celda).join(";")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="colaboracion_' + entidad.slug + "_" + new Date().toISOString().slice(0, 10) + '.csv"',
    },
  });
}
