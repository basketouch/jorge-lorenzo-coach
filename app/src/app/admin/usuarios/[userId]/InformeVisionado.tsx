import { formatDuracion, formatFechaHora, type FilaInforme, type InformeCurso } from "@/lib/informe-visionado";

function agruparPorModulo(filas: FilaInforme[]) {
  const grupos: { modulo: string; filas: FilaInforme[] }[] = [];
  for (const f of filas) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.modulo === f.modulo) ultimo.filas.push(f);
    else grupos.push({ modulo: f.modulo, filas: [f] });
  }
  return grupos;
}

function formatFechaCorta(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
}

function Barra({ valor, alto = 6 }: { valor: number; alto?: number }) {
  return (
    <div style={{ height: alto, borderRadius: alto, background: "rgba(255,255,255,0.07)", overflow: "hidden" }}>
      <div style={{ width: `${Math.min(100, Math.max(0, valor))}%`, height: "100%", background: "var(--oro)", borderRadius: alto, opacity: 0.85 }} />
    </div>
  );
}

const suave = { color: "var(--texto-suave)" } as const;

export default function InformeVisionado({ userId, cursos, error }: { userId: string; cursos: InformeCurso[]; error: string | null }) {
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 12, padding: "28px 28px 20px", gridColumn: "1 / -1" }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 6 }}>
        Registro de visionado
      </p>
      <p style={{ fontSize: 12, lineHeight: 1.6, maxWidth: 640, marginBottom: 28, ...suave }}>
        Actividad que informa el reproductor al ver cada vídeo en la web. No mide la atención ni acredita nada por sí mismo.
      </p>

      {error ? (
        <p style={{ fontSize: 13, ...suave }}>
          No se ha podido cargar el registro ({error}). ¿Está aplicada la migración <code>supabase_registro_visionado.sql</code>?
        </p>
      ) : cursos.length === 0 ? (
        <p style={{ fontSize: 13, ...suave }}>Este alumno no tiene acceso a ningún curso o módulo con vídeo.</p>
      ) : cursos.map((c) => {
        const t = c.totales;
        const pctReproducido = t.duracionTotalS > 0 ? (t.segundosComputables / t.duracionTotalS) * 100 : 0;
        return (
          <section key={c.cursoId} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>{c.titulo}</h3>
              <a
                href={`/api/admin/export-visionado?userId=${encodeURIComponent(userId)}&curso=${encodeURIComponent(c.slug)}`}
                style={{ fontSize: 12, textDecoration: "none", ...suave }}
              >
                ↓ Descargar CSV
              </a>
            </div>

            {/* Resumen: una cifra principal con barra y tres datos de apoyo */}
            <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 10, padding: "20px 22px", marginBottom: 26 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
                <p style={{ fontSize: 24, fontWeight: 700 }}>
                  {formatDuracion(t.segundosComputables)}
                  <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 8, ...suave }}>de {formatDuracion(t.duracionTotalS)} de vídeo reproducidos</span>
                </p>
                <p style={{ fontSize: 13, ...suave }}>{Math.round(pctReproducido)} %</p>
              </div>
              <Barra valor={pctReproducido} alto={8} />
              <div style={{ display: "flex", gap: 32, flexWrap: "wrap", marginTop: 18 }}>
                {[
                  { k: "Lecciones vistas", v: `${t.leccionesVistas} de ${t.leccionesTotal}` },
                  { k: "Con el 90 % o más visto", v: `${t.leccionesAl90} de ${t.leccionesTotal}` },
                  { k: "Marcadas como completadas", v: `${t.leccionesCompletadas} de ${t.leccionesTotal}` },
                ].map((d) => (
                  <div key={d.k}>
                    <p style={{ fontSize: 15, fontWeight: 600 }}>{d.v}</p>
                    <p style={{ fontSize: 11, marginTop: 2, ...suave }}>{d.k}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Módulos */}
            {agruparPorModulo(c.filas).map((m) => {
              const vistas = m.filas.filter((f) => f.segundosVistos > 0 || f.porcentajeMax > 0).length;
              const completadas = m.filas.filter((f) => f.completada).length;
              const dur = m.filas.reduce((a, f) => a + (f.duracionS ?? 0), 0);
              const repro = m.filas.reduce((a, f) => a + f.segundosComputables, 0);
              const pct = dur > 0 ? (repro / dur) * 100 : 0;
              return (
                <details key={m.modulo} style={{ borderTop: "1px solid var(--borde)" }}>
                  <summary style={{ cursor: "pointer", padding: "16px 2px", display: "grid", gridTemplateColumns: "minmax(0, 1fr) 140px 150px", gap: 16, alignItems: "center", listStyle: "none" }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{m.modulo}</span>
                    <Barra valor={pct} />
                    <span style={{ fontSize: 12, textAlign: "right", ...suave }}>{vistas}/{m.filas.length} vistas · {completadas} compl.</span>
                  </summary>
                  <div style={{ paddingBottom: 14 }}>
                    {m.filas.map((f) => {
                      const vista = f.segundosVistos > 0 || f.porcentajeMax > 0;
                      return (
                        <div key={f.leccionId} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 140px 150px", gap: 16, alignItems: "center", padding: "9px 2px 9px 14px" }}>
                          <div style={{ minWidth: 0 }}>
                            <p style={{ fontSize: 13, color: vista ? "var(--texto)" : "var(--texto-suave)" }}>{f.titulo}</p>
                            <p style={{ fontSize: 11, marginTop: 2, ...suave }}>
                              {f.duracionS ? formatDuracion(f.duracionS) : "—"}
                              {vista && ` · ${formatDuracion(f.segundosVistos)} reproducidos`}
                              {f.ultimaVista && ` · visto el ${formatFechaCorta(f.ultimaVista)}`}
                            </p>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div style={{ flex: 1 }}><Barra valor={f.porcentajeMax} alto={4} /></div>
                            <span style={{ fontSize: 11, width: 32, textAlign: "right", ...suave }}>{f.porcentajeMax > 0 ? `${f.porcentajeMax} %` : "—"}</span>
                          </div>
                          <p style={{ fontSize: 11, textAlign: "right", color: f.completada ? "#4a9" : "var(--texto-suave)" }}>
                            {f.completada ? `✓ ${f.completadaEn ? formatFechaHora(f.completadaEn) : "Completada"}` : ""}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
