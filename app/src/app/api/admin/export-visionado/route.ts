import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { cargarInformeAlumno, filasACsv } from "@/lib/informe-visionado";

// CSV del registro de visionado de un alumno: /api/admin/export-visionado?userId=...&curso=<slug>
export async function GET(req: NextRequest) {
  const { admin } = await requireAdmin();
  const userId = req.nextUrl.searchParams.get("userId");
  const cursoSlug = req.nextUrl.searchParams.get("curso");
  if (!userId) return NextResponse.json({ error: "Falta userId" }, { status: 400 });

  const [{ data: usuario }, informe] = await Promise.all([
    admin.from("usuarios").select("nombre, apellido").eq("id", userId).single(),
    cargarInformeAlumno(admin, userId),
  ]);
  if (!usuario) return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  if (informe.error) return NextResponse.json({ error: informe.error }, { status: 500 });

  const curso = cursoSlug ? informe.cursos.find((c) => c.slug === cursoSlug) : informe.cursos[0];
  if (!curso) return NextResponse.json({ error: "Curso no encontrado" }, { status: 404 });

  const nombre = `${usuario.nombre ?? ""} ${usuario.apellido ?? ""}`.trim().toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "alumno";

  return new NextResponse(filasACsv(curso.filas), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="visionado_${curso.slug}_${nombre}_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
