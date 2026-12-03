import { requireAdmin } from "@/lib/admin-guard";
import { notFound } from "next/navigation";
import AccesoToggle from "../AccesoToggle";
import AccesoModuloToggle from "./AccesoModuloToggle";
import EliminarUsuario from "./EliminarUsuario";
import EnviarEmailUsuario from "./EnviarEmailUsuario";
import InformeVisionado from "./InformeVisionado";
import EntidadUsuario from "./EntidadUsuario";
import { entidades } from "@/data/entidades";
import { cargarInformeAlumno } from "@/lib/informe-visionado";

function formatFecha(iso?: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}

export default async function UsuarioPerfil({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const { admin } = await requireAdmin();

  const [
    { data: usuario },
    { data: cursos },
    { data: modulos },
    { data: compras },
    { data: accesoModulos },
    { data: accesos },
    informe,
    { data: vinculosEntidad },
  ] = await Promise.all([
    admin.from("usuarios").select("*").eq("id", userId).single(),
    admin.from("cursos").select("id, slug, titulo, activo").order("id"),
    admin.from("modulos").select("id, titulo, orden, curso_id").order("orden"),
    admin.from("compras").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    admin.from("accesos_modulo").select("modulo_id").eq("user_id", userId),
    admin.from("accesos").select("created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
    cargarInformeAlumno(admin, userId),
    admin.from("usuario_entidad").select("entidad, origen, aviso_pago_en").eq("user_id", userId),
  ]);

  if (!usuario) notFound();

  const accesoModuloIds = new Set(accesoModulos?.map((a) => a.modulo_id) ?? []);
  // Cursos que el alumno tiene: comprados, o con algún módulo suelto.
  const tieneCurso = (cursoId: number) =>
    !!compras?.some((c) => c.curso_id === cursoId) ||
    !!modulos?.some((m) => m.curso_id === cursoId && accesoModuloIds.has(m.id));
  const cursosConAcceso = cursos?.filter((c) => tieneCurso(c.id)) ?? [];
  const cursosSinAcceso = cursos?.filter((c) => !tieneCurso(c.id)) ?? [];

  // Progreso sobre las lecciones con vídeo a las que tiene acceso (mismo criterio que el informe).
  const leccionesTotal = informe.cursos.reduce((a, c) => a + c.totales.leccionesTotal, 0);
  const completadas = informe.cursos.reduce((a, c) => a + c.totales.leccionesCompletadas, 0);
  const pctCompletado = leccionesTotal > 0 ? Math.round((completadas / leccionesTotal) * 100) : 0;

  const comprasVisibles = compras?.filter((c) => cursos?.some((cur) => cur.id === c.curso_id)) ?? [];
  const etiquetaCard = { fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 16 } as const;

  return (
    <>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <a href="/admin/usuarios" style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none" }}>
          ← Todos los usuarios
        </a>
        <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: 20 }}>
          <div style={{
            width: 56, height: 56, borderRadius: "50%",
            background: "var(--oro)", color: "var(--negro)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 22, fontWeight: 800, flexShrink: 0,
          }}>
            {(usuario.nombre?.[0] ?? "?").toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ marginBottom: 4 }}>{usuario.nombre} {usuario.apellido}</h2>
            <p style={{ color: "var(--texto-suave)", fontSize: 14 }}>{usuario.email ?? "—"}</p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {usuario.email && (
              <EnviarEmailUsuario
                email={usuario.email}
                nombre={`${usuario.nombre} ${usuario.apellido ?? ""}`.trim()}
              />
            )}
            <EliminarUsuario userId={userId} nombre={`${usuario.nombre} ${usuario.apellido}`} />
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>

        {/* Información */}
        <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 24 }}>
          <p style={etiquetaCard}>Información</p>
          {[
            { label: "Email", valor: usuario.email ?? "—" },
            { label: "Último acceso", valor: formatFecha(accesos?.[0]?.created_at) },
            { label: "Cursos", valor: cursosConAcceso.length > 0 ? String(cursosConAcceso.length) : "Ninguno" },
          ].map(({ label, valor }) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--borde)" }}>
              <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>{label}</span>
              <span style={{ fontSize: 13, color: "var(--texto)", fontWeight: 600, textAlign: "right", wordBreak: "break-all" }}>{valor}</span>
            </div>
          ))}
          <EntidadUsuario
            userId={userId}
            vinculos={(vinculosEntidad ?? []).map((v) => ({ entidad: v.entidad, origen: v.origen, avisoPago: !!v.aviso_pago_en }))}
            opciones={entidades.map((e) => ({ slug: e.slug, nombre: e.nombreCorto ?? e.nombre }))}
          />
          <div style={{ paddingTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>Lecciones marcadas como completadas</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{completadas} / {leccionesTotal}</span>
            </div>
            <div style={{ height: 6, borderRadius: 3, background: "var(--borde)", overflow: "hidden" }}>
              <div style={{ width: `${pctCompletado}%`, height: "100%", background: "var(--oro)" }} />
            </div>
          </div>
        </div>

        {/* Pagos */}
        <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 24 }}>
          <p style={etiquetaCard}>Pagos</p>
          {comprasVisibles.length > 0 ? comprasVisibles.map((c) => {
            const manual = c.stripe_session_id?.startsWith("admin-");
            return (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--borde)" }}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 13, color: "var(--texto)", fontWeight: 600 }}>
                    {cursos?.find((cur) => cur.id === c.curso_id)?.titulo ?? "—"}
                  </p>
                  <p title={c.stripe_session_id ?? undefined} style={{ fontSize: 11, color: "var(--texto-suave)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {manual ? "Acceso manual" : `Orden ${(c.stripe_session_id ?? "—").slice(0, 18)}…`}
                  </p>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <span style={{
                    fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 4, letterSpacing: "0.06em", textTransform: "uppercase",
                    border: `1px solid ${manual ? "var(--borde)" : "#4a9"}`, color: manual ? "var(--texto-suave)" : "#4a9",
                  }}>
                    {manual ? "Manual" : "Pagado"}
                  </span>
                  <p style={{ fontSize: 12, color: "var(--texto-suave)", marginTop: 6 }}>{formatFecha(c.created_at)}</p>
                </div>
              </div>
            );
          }) : (
            <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>Sin pagos registrados.</p>
          )}
        </div>

        <InformeVisionado userId={userId} cursos={informe.cursos} error={informe.error} />

        {/* Acceso a cursos + historial */}
        {cursosConAcceso.map((curso) => {
          const comprasCurso = compras?.filter((c) => c.curso_id === curso.id) ?? [];
          const tieneAcceso = comprasCurso.length > 0;
          const modulosCurso = modulos?.filter((m) => m.curso_id === curso.id) ?? [];

          return (
            <div key={curso.id} style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 24, gridColumn: "1 / -1" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                <div>
                  <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 4 }}>
                    {curso.activo ? "Curso activo" : "Próximo curso"}
                  </p>
                  <h3 style={{ fontSize: 15, fontWeight: 700 }}>{curso.titulo}</h3>
                </div>
                <AccesoToggle userId={userId} cursoId={curso.id} cursoSlug={curso.slug} tieneAcceso={tieneAcceso} />
              </div>

              <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 20 }}>
                {[
                  { k: "Estado", v: tieneAcceso ? "Curso completo" : "Módulos sueltos" },
                  { k: "Compras", v: String(comprasCurso.length) },
                  { k: "Última compra", v: formatFecha(comprasCurso[0]?.created_at) },
                ].map((d) => (
                  <div key={d.k} style={{ border: "1px solid var(--borde)", borderRadius: 8, padding: "10px 16px", minWidth: 150 }}>
                    <p style={{ fontSize: 11, color: "var(--texto-suave)", marginBottom: 4 }}>{d.k}</p>
                    <p style={{ fontSize: 14, fontWeight: 700, color: tieneAcceso && d.k === "Estado" ? "#4a9" : "var(--texto)" }}>{d.v}</p>
                  </div>
                ))}
              </div>

              <details style={{ border: "1px solid var(--borde)", borderRadius: 8 }}>
                <summary style={{ cursor: "pointer", padding: "12px 14px", fontSize: 13, fontWeight: 600 }}>
                  Acceso por módulo
                  <span style={{ fontWeight: 400, color: "var(--texto-suave)", fontSize: 12, marginLeft: 8 }}>
                    {tieneAcceso
                      ? "incluidos en el curso completo"
                      : `${modulosCurso.filter((m) => accesoModuloIds.has(m.id)).length} de ${modulosCurso.length} con acceso`}
                  </span>
                </summary>
                <div style={{ padding: "0 14px 8px" }}>
                  {modulosCurso.length > 0 ? modulosCurso.map((m) => (
                    <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "8px 0", borderTop: "1px solid var(--borde)" }}>
                      <span style={{ fontSize: 12, color: "var(--texto-suave)" }}>
                        <span style={{ color: "var(--oro)", fontWeight: 700, marginRight: 6 }}>{String(m.orden).padStart(2, "0")}.</span>
                        {m.titulo}
                      </span>
                      {tieneAcceso ? (
                        <span style={{ fontSize: 11, color: "#4a9", flexShrink: 0 }}>✓ Incluido</span>
                      ) : (
                        <AccesoModuloToggle userId={userId} moduloId={m.id} tieneAcceso={accesoModuloIds.has(m.id)} />
                      )}
                    </div>
                  )) : (
                    <p style={{ fontSize: 13, color: "var(--texto-suave)", padding: "8px 0" }}>Sin módulos.</p>
                  )}
                </div>
              </details>
            </div>
          );
        })}

        {cursosSinAcceso.length > 0 && (
          <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 24, gridColumn: "1 / -1" }}>
            <p style={etiquetaCard}>Otros cursos sin acceso</p>
            {cursosSinAcceso.map((curso) => (
              <div key={curso.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: "1px solid var(--borde)" }}>
                <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>{curso.titulo}</span>
                <AccesoToggle userId={userId} cursoId={curso.id} cursoSlug={curso.slug} tieneAcceso={false} />
              </div>
            ))}
          </div>
        )}

      </div>
    </>
  );
}
