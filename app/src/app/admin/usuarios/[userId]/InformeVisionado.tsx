import { formatDuracion, formatFechaHora, type InformeCurso } from "@/lib/informe-visionado";

const etiqueta = { fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)" } as const;
const th = { textAlign: "left", fontSize: 11, color: "var(--texto-suave)", fontWeight: 600, padding: "8px 8px", borderBottom: "1px solid var(--borde)", whiteSpace: "nowrap" } as const;
const td = { fontSize: 12, padding: "8px 8px", borderBottom: "1px solid var(--borde)", verticalAlign: "top" } as const;

export default function InformeVisionado({ userId, cursos, error }: { userId: string; cursos: InformeCurso[]; error: string | null }) {
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 24, gridColumn: "1 / -1" }}>
      <p style={{ ...etiqueta, marginBottom: 4 }}>Registro de visionado</p>
      <p style={{ fontSize: 12, color: "var(--texto-suave)", marginBottom: 20, maxWidth: 720 }}>
        Datos que informa el reproductor mientras el alumno ve cada vídeo en la web. Es un registro de actividad:
        no mide la atención ni constituye por sí mismo una acreditación.
      </p>

      {error ? (
        <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>
          No se ha podido cargar el registro ({error}). ¿Está aplicada la migración <code>supabase_registro_visionado.sql</code>?
        </p>
      ) : cursos.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>No hay cursos con vídeo.</p>
      ) : cursos.map((c) => {
        const t = c.totales;
        const resumen = [
          { k: "Lecciones vistas", v: `${t.leccionesVistas} / ${t.leccionesTotal}` },
          { k: "Marcadas como completadas", v: `${t.leccionesCompletadas} / ${t.leccionesTotal}` },
          { k: "Con al menos el 90 % visto", v: `${t.leccionesAl90} / ${t.leccionesTotal}` },
          { k: "Vídeo reproducido", v: `${formatDuracion(t.segundosComputables)} de ${formatDuracion(t.duracionTotalS)}` },
        ];
        return (
          <div key={c.cursoId} style={{ marginBottom: 28 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>{c.titulo}</h3>
              <a
                href={`/api/admin/export-visionado?userId=${encodeURIComponent(userId)}&curso=${encodeURIComponent(c.slug)}`}
                style={{ fontSize: 12, fontWeight: 600, padding: "7px 16px", borderRadius: 6, border: "1px solid var(--borde)", color: "var(--texto-suave)", textDecoration: "none" }}
              >
                ↓ Exportar CSV
              </a>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 16 }}>
              {resumen.map((r) => (
                <div key={r.k} style={{ border: "1px solid var(--borde)", borderRadius: 8, padding: "10px 14px" }}>
                  <p style={{ fontSize: 11, color: "var(--texto-suave)", marginBottom: 4 }}>{r.k}</p>
                  <p style={{ fontSize: 14, fontWeight: 700 }}>{r.v}</p>
                </div>
              ))}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
                <thead>
                  <tr>
                    <th style={th}>Lección</th>
                    <th style={th}>Duración</th>
                    <th style={th}>% máx. visto</th>
                    <th style={th}>Reproducido</th>
                    <th style={th}>Completada</th>
                    <th style={th}>Última visualización</th>
                  </tr>
                </thead>
                <tbody>
                  {c.filas.map((f) => (
                    <tr key={f.leccionId}>
                      <td style={td}>
                        <span style={{ color: "var(--texto-suave)", fontSize: 11, display: "block" }}>{f.modulo}</span>
                        {f.titulo}
                      </td>
                      <td style={{ ...td, color: "var(--texto-suave)", whiteSpace: "nowrap" }}>{f.duracionS ? formatDuracion(f.duracionS) : "—"}</td>
                      <td style={{ ...td, whiteSpace: "nowrap", fontWeight: f.porcentajeMax >= 90 ? 700 : 400 }}>{f.porcentajeMax > 0 ? `${f.porcentajeMax} %` : "—"}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{f.segundosVistos > 0 ? formatDuracion(f.segundosVistos) : "—"}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>
                        {f.completada ? (formatFechaHora(f.completadaEn) || "Sí (sin fecha)") : "—"}
                      </td>
                      <td style={{ ...td, color: "var(--texto-suave)", whiteSpace: "nowrap" }}>{formatFechaHora(f.ultimaVista) || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
