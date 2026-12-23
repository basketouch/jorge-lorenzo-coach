import Link from "next/link";
import Stripe from "stripe";
import { requireAdmin } from "@/lib/admin-guard";
import { entidades } from "@/data/entidades";
import { collaborationVideos } from "@/lib/collaboration-analytics";

export const dynamic = "force-dynamic";

// Las páginas de entidad empezaron a recibir visitas en diciembre de 2026.
const DESDE = Math.floor(new Date("2026-12-01T00:00:00Z").getTime() / 1000);
const MAX_SESIONES = 2000;

type Resumen = {
  sesionesPago: number;
  pruebas: number;
  compras: number;
  ingresosCent: number;
  porEnvio: Record<string, { sesionesPago: number; compras: number }>;
};

const vacio = (): Resumen => ({ sesionesPago: 0, pruebas: 0, compras: 0, ingresosCent: 0, porEnvio: {} });

async function cargarResumenes(): Promise<{ porEntidad: Record<string, Resumen>; canjes: Record<string, number | null>; error?: string }> {
  const porEntidad: Record<string, Resumen> = {};
  const canjes: Record<string, number | null> = {};
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // Una sesión corresponde a una página de pago creada por Stripe, no a una persona ni a un intento de cargo.
    // Se cuentan también las sesiones que no llegan a pagarse.
    let leidas = 0;
    for await (const s of stripe.checkout.sessions.list({ created: { gte: DESDE }, limit: 100 })) {
      if (++leidas > MAX_SESIONES) break;
      const slug = s.metadata?.entidad;
      if (!slug) continue;
      const r = (porEntidad[slug] ??= vacio());
      if (s.metadata?.internal_test === "true" && s.payment_status !== "paid") { r.pruebas++; continue; }
      const envio = s.metadata?.utm_content || "sin envío";
      const e = (r.porEnvio[envio] ??= { sesionesPago: 0, compras: 0 });
      r.sesionesPago++;
      e.sesionesPago++;
      if (s.payment_status === "paid") {
        r.compras++;
        e.compras++;
        r.ingresosCent += s.amount_total ?? 0;
      }
    }
    // Canjes del código: la cifra con la que se contaría una comisión.
    for (const e of entidades) {
      if (!e.codigo) continue;
      const found = await stripe.promotionCodes.list({ code: e.codigo, limit: 1 });
      canjes[e.slug] = found.data[0]?.times_redeemed ?? null;
    }
    return { porEntidad, canjes };
  } catch (err) {
    return { porEntidad, canjes, error: err instanceof Error ? err.message : "No se pudo consultar Stripe" };
  }
}

const eur = (cent: number) => (cent / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const th = { textAlign: "left", padding: "12px 16px", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--texto-suave)" } as const;
const td = { padding: "14px 16px", color: "var(--texto-suave)" } as const;

type WebStats = { entity: string; campaign: string | null; views: number; visitors: number; clicks: number; clickers: number; viewers: number };
type VideoStats = { entity: string; campaign: string | null; video_id: string; viewers: number; plays: number; seconds: number; percent: number; p25: number; p50: number; p75: number; p100: number };
const formatTime = (s: number) => `${Math.floor(s/60)} min ${s%60} s`;

export default async function AdminColaboradores() {
  const { admin } = await requireAdmin();
  const [{ porEntidad, canjes, error }, analytics] = await Promise.all([
    cargarResumenes(), admin.rpc("collaboration_analytics_summary"),
  ]);
  const web: WebStats[] = analytics.data?.web ?? [];
  const videos: VideoStats[] = analytics.data?.videos ?? [];
  const lista = entidades.filter((e) => e.slug !== "ejemplo");

  return (
    <>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--oro)", marginBottom: 8 }}>Admin</p>
      <h2 style={{ marginBottom: 8 }}>Colaboradores</h2>
      <p style={{ color: "var(--texto-suave)", fontSize: 14, marginBottom: 12, maxWidth: 760 }}>
        Datos desde el 1 de diciembre de 2026. Las sesiones de pago son páginas de pago creadas en Stripe;
        las compras son sesiones pagadas. Los canjes del código vienen de Stripe y son la base para contar una comisión.
      </p>
      <p style={{ color: "var(--texto-suave)", fontSize: 12, marginBottom: 32, maxWidth: 760 }}>
        La analítica web mide navegadores con consentimiento (no personas identificadas). Las pruebas de administradores con sesión iniciada se excluyen a partir de la nueva medición; las históricas no pueden identificarse con certeza. Stripe conserva las compras pagadas, incluso las de administradores.
        Los visionados son nuevos desde la activación del seguimiento; no se pueden reconstruir los anteriores.
      </p>

      {analytics.error && <p style={{ color: "#e07a5f" }}>Analítica web no disponible.</p>}
      {error && (
        <p style={{ color: "#e07a5f", fontSize: 14, marginBottom: 24 }}>No se pudo leer Stripe: {error}</p>
      )}

      <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 1120 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--borde)", background: "rgba(255,255,255,0.02)" }}>
              {["Colaborador", "Código", "Visitas / navegadores", "Clics / navegadores", "Navegadores con vídeo", "Sesiones de pago creadas", "Compras pagadas", "Ingresos", "Canjes del código", "Alumnos"].map((h) => (
                <th key={h} style={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => {
              const r = porEntidad[e.slug] ?? vacio();
              const w = web.find(x => x.entity === e.slug && x.campaign === null);
              const webByCampaign = web.filter(x => x.entity === e.slug && x.campaign !== null);
              const envios = [...new Set([...Object.keys(r.porEnvio), ...webByCampaign.map(x => x.campaign!)])].sort();
              const videoList = videos.filter(x => x.entity === e.slug && x.campaign === null);
              return (
                <tr key={e.slug} style={{ borderBottom: "1px solid var(--borde)", verticalAlign: "top" }}>
                  <td style={{ ...td, color: "var(--blanco)", fontWeight: 500 }}>
                    <Link href={`/colaboraciones/${e.slug}`} target="_blank" style={{ color: "var(--blanco)", textDecoration: "none" }}>
                      {e.nombreCorto ?? e.nombre}
                    </Link>
                    <div style={{ fontSize: 12, fontWeight: 400, color: "var(--texto-suave)" }}>{e.tipo ?? ""}</div>
                    {envios.length > 0 && (
                      <div style={{ fontSize: 11, fontWeight: 400, color: "var(--texto-suave)", marginTop: 6 }}>
                        {envios.map(envio => {
                          const v = r.porEnvio[envio] ?? { sesionesPago: 0, compras: 0 };
                          const a = webByCampaign.find(x => x.campaign === envio);
                          return <div key={envio} style={{ marginBottom: 5 }}><strong>{envio}</strong>: {analytics.error ? "analítica no disponible" : `${a?.visitors ?? 0} navegadores · ${a?.clicks ?? 0} clics · ${a?.viewers ?? 0} con vídeo`} · {v.sesionesPago} sesiones de pago · {v.compras} compras</div>;
                        })}
                      </div>
                    )}
                    {videoList.length > 0 && <details style={{ marginTop: 10, fontSize: 12, fontWeight: 400 }}>
                      <summary style={{ cursor: "pointer", color: "var(--oro)" }}>Detalle de vídeos</summary>
                      {videoList.map(video => <div key={video.video_id} style={{ marginTop: 8 }}>
                        <strong>{collaborationVideos(e.slug).find(x => x.id === video.video_id)?.title ?? "Vídeo"}</strong>
                        <div>{video.viewers} navegadores · {video.plays} reproducciones · {formatTime(video.seconds)} acumulados · {video.percent}% medio</div>
                        <div>25%: {video.p25} · 50%: {video.p50} · 75%: {video.p75} · 100%: {video.p100} (navegadores)</div>
                        {videos.filter(x => x.entity === e.slug && x.video_id === video.video_id && x.campaign !== null).map(x => <div key={x.campaign}>{x.campaign}: {x.viewers} navegadores · {formatTime(x.seconds)} · {x.percent}% medio</div>)}
                      </div>)}
                    </details>}
                  </td>
                  <td style={{ ...td, fontFamily: "monospace", fontSize: 12 }}>{e.codigo ?? <span style={{ color: "var(--borde)" }}>sin código</span>}</td>
                  <td style={td}>{analytics.error ? "—" : `${w?.views ?? 0} / ${w?.visitors ?? 0}`}</td>
                  <td style={td}>{analytics.error ? "—" : `${w?.clicks ?? 0} / ${w?.clickers ?? 0}`}</td>
                  <td style={td}>{analytics.error ? "—" : w?.viewers ?? 0}</td>
                  <td style={td}>{r.sesionesPago}{r.pruebas > 0 && <div style={{ fontSize: 11 }}>{r.pruebas} pruebas excluidas</div>}</td>
                  <td style={{ ...td, color: "var(--blanco)", fontWeight: 600 }}>{r.compras}</td>
                  <td style={td}>{eur(r.ingresosCent)}</td>
                  <td style={td}>{e.codigo ? (canjes[e.slug] ?? "—") : "—"}</td>
                  <td style={td}>
                    <a href={`/api/admin/export-entidad?entidad=${e.slug}&todos=1`} style={{ color: "var(--oro)", textDecoration: "none", fontSize: 12 }}>
                      CSV →
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
