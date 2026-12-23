import Link from "next/link";
import Stripe from "stripe";
import { requireAdmin } from "@/lib/admin-guard";
import { entidades } from "@/data/entidades";

export const dynamic = "force-dynamic";

// Las páginas de entidad empezaron a recibir visitas en diciembre de 2026.
const DESDE = Math.floor(new Date("2026-12-01T00:00:00Z").getTime() / 1000);
const MAX_SESIONES = 2000;

type Resumen = {
  sesionesPago: number;
  compras: number;
  ingresosCent: number;
  porEnvio: Record<string, { sesionesPago: number; compras: number }>;
};

const vacio = (): Resumen => ({ sesionesPago: 0, compras: 0, ingresosCent: 0, porEnvio: {} });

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

export default async function AdminColaboradores() {
  await requireAdmin();
  const { porEntidad, canjes, error } = await cargarResumenes();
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
        Una persona puede generar varias sesiones de pago, incluidas tus propias pruebas. No son visitantes únicos ni pagos fallidos.
        Este panel no mide los clics en comprar ni las reproducciones de vídeos. Los datos se consultan en Stripe en cada visita.
      </p>

      {error && (
        <p style={{ color: "#e07a5f", fontSize: 14, marginBottom: 24 }}>No se pudo leer Stripe: {error}</p>
      )}

      <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 760 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--borde)", background: "rgba(255,255,255,0.02)" }}>
              {["Colaborador", "Código", "Sesiones de pago creadas", "Compras pagadas", "Ingresos", "Canjes del código", "Alumnos"].map((h) => (
                <th key={h} style={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => {
              const r = porEntidad[e.slug] ?? vacio();
              const envios = Object.entries(r.porEnvio).sort(([a], [b]) => a.localeCompare(b));
              return (
                <tr key={e.slug} style={{ borderBottom: "1px solid var(--borde)", verticalAlign: "top" }}>
                  <td style={{ ...td, color: "var(--blanco)", fontWeight: 500 }}>
                    <Link href={`/colaboraciones/${e.slug}`} target="_blank" style={{ color: "var(--blanco)", textDecoration: "none" }}>
                      {e.nombreCorto ?? e.nombre}
                    </Link>
                    <div style={{ fontSize: 12, fontWeight: 400, color: "var(--texto-suave)" }}>{e.tipo ?? ""}</div>
                    {envios.length > 0 && (
                      <div style={{ fontSize: 11, fontWeight: 400, color: "var(--texto-suave)", marginTop: 6 }}>
                        {envios.map(([envio, v]) => `${envio}: ${v.sesionesPago} ${v.sesionesPago === 1 ? "sesión de pago" : "sesiones de pago"}, ${v.compras} ${v.compras === 1 ? "compra pagada" : "compras pagadas"}`).join(" · ")}
                      </div>
                    )}
                  </td>
                  <td style={{ ...td, fontFamily: "monospace", fontSize: 12 }}>{e.codigo ?? <span style={{ color: "var(--borde)" }}>sin código</span>}</td>
                  <td style={td}>{r.sesionesPago}</td>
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
