import { requireAdmin } from "@/lib/admin-guard";
import CrearUsuario from "./CrearUsuario";
import InvitarUsuario from "./InvitarUsuario";
import UsuariosTable from "./UsuariosTable";
import { entidades } from "@/data/entidades";
import { formatDuracion } from "@/lib/informe-visionado";

export default async function AdminUsuarios({ searchParams }: { searchParams: Promise<{ entidad?: string }> }) {
  const { admin } = await requireAdmin();
  const { entidad: entidadFiltro } = await searchParams;

  const { data: todosUsuarios } = await admin
    .from("usuarios")
    .select("id, nombre, apellido, email, is_admin")
    .eq("is_admin", false)
    .order("nombre");

  if (!todosUsuarios) return <p>Error cargando datos.</p>;

  // Entidad de origen (migración supabase_origen_entidad.sql). Si aún no está aplicada, no hay filtros.
  const { data: vinculos } = await admin.from("usuario_entidad").select("user_id, entidad");
  const porEntidad = new Map<string, Set<string>>();
  vinculos?.forEach((v) => {
    if (!porEntidad.has(v.entidad)) porEntidad.set(v.entidad, new Set());
    porEntidad.get(v.entidad)!.add(v.user_id);
  });
  const entidadesConAlumnos = entidades.filter((e) => porEntidad.has(e.slug));
  const filtro = entidadesConAlumnos.find((e) => e.slug === entidadFiltro);
  const usuarios = filtro ? todosUsuarios.filter((u) => porEntidad.get(filtro.slug)!.has(u.id)) : todosUsuarios;

  const userIds = usuarios.map((u) => u.id);

  const [{ data: accesos }, { data: progresos }, { data: bdlAccesos }] = await Promise.all([
    admin.from("accesos").select("user_id, created_at").in("user_id", userIds).order("created_at", { ascending: false }),
    admin.from("progreso").select("user_id, completada").in("user_id", userIds),
    admin.from("bdl_user_access").select("user_id, access_level").in("user_id", userIds),
  ]);

  const ultimoAccesoMap: Record<string, string> = {};
  accesos?.forEach((a) => {
    if (!ultimoAccesoMap[a.user_id]) ultimoAccesoMap[a.user_id] = a.created_at;
  });

  const progresosMap: Record<string, { completadas: number; total: number }> = {};
  usuarios.forEach((u) => {
    const ups = progresos?.filter((pr) => pr.user_id === u.id) ?? [];
    progresosMap[u.id] = {
      completadas: ups.filter((pr) => pr.completada).length,
      total: ups.length,
    };
  });

  // Resumen de visionado (migración supabase_registro_visionado.sql). Si aún no está aplicada, la columna queda en «—».
  const { data: visionados } = await admin
    .from("progreso")
    .select("user_id, segundos_vistos, duracion_s")
    .in("user_id", userIds)
    .gt("segundos_vistos", 0);
  const visionadoMap: Record<string, string> = {};
  const segundosPorUsuario: Record<string, number> = {};
  visionados?.forEach((v) => {
    const s = v.duracion_s ? Math.min(v.segundos_vistos, v.duracion_s) : v.segundos_vistos;
    segundosPorUsuario[v.user_id] = (segundosPorUsuario[v.user_id] ?? 0) + s;
  });
  Object.entries(segundosPorUsuario).forEach(([id, s]) => { visionadoMap[id] = formatDuracion(s); });

  const bdlAccesoMap: Record<string, boolean> = {};
  bdlAccesos?.forEach((a) => { if (a.access_level === "member") bdlAccesoMap[a.user_id] = true; });

  return (
    <>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 8 }}>Admin</p>
      <h2 style={{ marginBottom: 8 }}>Usuarios</h2>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
        <p style={{ color: "var(--texto-suave)" }}>{usuarios.length} alumnos registrados</p>
        <div style={{ display: "flex", gap: 10 }}>
          <a
            href="/api/admin/export-usuarios"
            style={{
              fontSize: 12, fontWeight: 600, padding: "7px 16px", borderRadius: 6,
              border: "1px solid var(--borde)", color: "var(--texto-suave)",
              textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6,
            }}
          >
            ↓ Exportar CSV
          </a>
          <InvitarUsuario />
          <CrearUsuario />
        </div>
      </div>

      {entidadesConAlumnos.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 24 }}>
          <span style={{ fontSize: 12, color: "var(--texto-suave)", marginRight: 4 }}>Origen:</span>
          {[{ slug: "", nombre: "Todos", n: todosUsuarios.length }, ...entidadesConAlumnos.map((e) => ({ slug: e.slug, nombre: e.nombreCorto ?? e.nombre, n: porEntidad.get(e.slug)!.size }))].map((e) => {
            const activo = (filtro?.slug ?? "") === e.slug;
            return (
              <a key={e.slug} href={e.slug ? "/admin/usuarios?entidad=" + e.slug : "/admin/usuarios"}
                style={{ fontSize: 12, padding: "5px 12px", borderRadius: 999, textDecoration: "none",
                  border: "1px solid " + (activo ? "var(--oro)" : "var(--borde)"), color: activo ? "var(--oro)" : "var(--texto-suave)" }}>
                {e.nombre} <span style={{ opacity: 0.6 }}>{e.n}</span>
              </a>
            );
          })}
          {filtro && (
            <a href={"/api/admin/export-entidad?entidad=" + filtro.slug}
              style={{ fontSize: 12, padding: "5px 12px", borderRadius: 6, textDecoration: "none", border: "1px solid var(--borde)", color: "var(--texto-suave)", marginLeft: "auto" }}>
              ↓ Informe de {filtro.nombreCorto ?? filtro.nombre} (CSV)
            </a>
          )}
        </div>
      )}

      <UsuariosTable
        usuarios={usuarios}
        ultimoAccesoMap={ultimoAccesoMap}
        progresosMap={progresosMap}
        bdlAccesoMap={bdlAccesoMap}
        visionadoMap={visionadoMap}
      />
    </>
  );
}
