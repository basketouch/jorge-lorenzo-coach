import "server-only";
import Stripe from "stripe";
import { entidades } from "@/data/entidades";
import { requireAdmin } from "@/lib/admin-guard";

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

export const emptySummary = (): Resumen => ({ sesionesPago: 0, pruebas: 0, compras: 0, ingresosCent: 0, porEnvio: {} });

async function cargarResumenes(slug?: string): Promise<{ porEntidad: Record<string, Resumen>; canjes: Record<string, number | null>; error?: string }> {
  const porEntidad: Record<string, Resumen> = {};
  const canjes: Record<string, number | null> = {};
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // Una sesión corresponde a una página de pago creada por Stripe, no a una persona ni a un intento de cargo.
    // Se cuentan también las sesiones que no llegan a pagarse.
    let leidas = 0;
    for await (const s of stripe.checkout.sessions.list({ created: { gte: DESDE }, limit: 100 })) {
      if (++leidas > MAX_SESIONES) return { porEntidad, canjes, error: "Se alcanzó el límite de sesiones consultadas; las cifras están incompletas." };
      const entidadSlug = s.metadata?.entidad;
      if (!entidadSlug || (slug && entidadSlug !== slug)) continue;
      const r = (porEntidad[entidadSlug] ??= emptySummary());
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
      if (!slug || e.slug !== slug) continue;
      if (!e.codigo) continue;
      try {
        const found = await stripe.promotionCodes.list({ code: e.codigo, limit: 1 });
        canjes[e.slug] = found.data[0]?.times_redeemed ?? null;
      } catch {
        canjes[e.slug] = null;
      }
    }
    return { porEntidad, canjes };
  } catch (err) {
    return { porEntidad, canjes, error: err instanceof Error ? err.message : "No se pudo consultar Stripe" };
  }
}

export type WebStats = { entity: string; campaign: string | null; views: number; visitors: number; clicks: number; clickers: number; viewers: number };
export type VideoStats = { entity: string; campaign: string | null; video_id: string; viewers: number; plays: number; seconds: number; percent: number; p25: number; p50: number; p75: number; p100: number };
export const formatTime = (s: number) => `${Math.floor(s/60)} min ${s%60} s`;

export const eur = (cent: number) => (cent / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

export async function loadMetrics(slug?: string) {
  const { admin } = await requireAdmin();
  const [stripe, analytics] = await Promise.all([
    cargarResumenes(slug), admin.rpc("collaboration_analytics_summary"),
  ]);
  const web: WebStats[] = analytics.data?.web ?? [];
  const videos: VideoStats[] = analytics.data?.videos ?? [];
  return { ...stripe, web, videos, webError: Boolean(analytics.error) };
}
