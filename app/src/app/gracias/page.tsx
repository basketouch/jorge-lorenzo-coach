import type { Metadata } from "next";
import Link from "next/link";
import Stripe from "stripe";
import {giftIntentDigest} from "@/lib/course-gifts";
import {scoutingSession} from "@/lib/scouting-payment-links";
import { createAdminClient } from "@/lib/supabase-admin";
import Footer from "@/components/Footer";
import MetaPurchaseThanks from "@/components/MetaPurchaseThanks";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gracias por tu compra — Jorge Lorenzo",
  robots: { index: false, follow: false },
};

type Pago = { sessionId: string; value: number | null; currency: string; live: boolean; accessReady: boolean; gift: boolean; giftRevoked: boolean };

/** Lee de Stripe el importe de un pago ya cobrado para enviarlo a Meta. Si algo falla, no se envía nada. */
async function leerPago(sessionId: string | undefined): Promise<Pago | null> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) return null;
  try {
    const session = await new Stripe(process.env.STRIPE_SECRET_KEY).checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid" || session.status !== "complete" || session.mode !== "payment") return null;
    const db=createAdminClient();
    const {data: compra} = await db.from("compras").select("id").eq("stripe_session_id",sessionId).maybeSingle();
    const gift=Boolean(giftIntentDigest(session.client_reference_id)&&scoutingSession(session)&&session.amount_total===12000);
    const giftRecord=gift&&compra?await db.from("course_gifts").select("state").eq("compra_id",compra.id).maybeSingle():null;
    return {
      sessionId,
      live: session.livemode,
      accessReady: gift?Boolean(giftRecord?.data&&giftRecord.data.state!=="revoked"):Boolean(compra),
      gift, giftRevoked:giftRecord?.data?.state==="revoked",
      value: session.amount_total ? session.amount_total / 100 : null,
      currency: (session.currency ?? "eur").toUpperCase(),
    };
  } catch {
    return null;
  }
}

export default async function GraciasPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const sessionId = typeof params.session_id === "string" ? params.session_id : undefined;
  const pago = await leerPago(sessionId);

  return (
    <>
      {pago?.live && <MetaPurchaseThanks sessionId={pago.sessionId} value={pago.value} currency={pago.currency} />}

      <nav>
        <Link href="/" className="nav-logo">Jorge <span>Lorenzo</span></Link>
        <div className="nav-links">
          <Link href="/login" className="nav-cta">Iniciar sesión</Link>
        </div>
      </nav>

      <div style={{ paddingTop: 64 }}>
        <div className="container" style={{ maxWidth: 640, paddingTop: 48, paddingBottom: 64, textAlign: "center" }}>
          <p style={{ fontSize: 40, marginBottom: 8 }}>{pago ? "✓" : "…" }</p>
          <p className="section-label">{pago ? "Pago confirmado" : "Comprobación de pago"}</p>
          <h1 style={{ marginBottom: 16 }}>{pago ? "Gracias por tu compra" : "Tu inscripción"}</h1>
          <p style={{ color: "var(--texto-suave)", lineHeight: 1.6, marginBottom: 32 }}>
            {pago?.gift ? (pago.giftRevoked?"Este regalo ya no está disponible. Consulta tu justificante de pago.":pago.accessReady?"Tu regalo está disponible en Mis regalos.":"Pago confirmado. Estamos registrando tu regalo; inténtalo en unos instantes.") : pago?.accessReady ? "El acceso a tu curso ya está registrado." : pago ? "El pago está confirmado. Si has comprado una formación, el acceso se registrará tras la validación del pago." : "No podemos confirmar el pago desde esta página. Si ya lo has realizado, revisa el justificante de Stripe o vuelve a intentarlo en unos instantes."}
          </p>

          <div style={{ textAlign: "left", background: "var(--oscuro)", border: "1px solid var(--borde)", borderRadius: 12, padding: 24, marginBottom: 32 }}>
            <p style={{ fontWeight: 700, marginBottom: 8 }}>Tu área privada</p>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.6, marginBottom: 16 }}>
              Si ya tienes cuenta, inicia sesión. Si es tu primera compra, podrás establecer tu contraseña con el correo que utilizaste al pagar.
            </p>
            {pago?.gift ? <><Link href="/cuenta/regalos" className="btn-primary" style={{display:"inline-block"}}>Mis regalos →</Link><p style={{marginTop:12}}><Link href="/activar-acceso">Activar mi cuenta</Link></p></> : <Link href="/activar-acceso" className="btn-primary" style={{ display: "inline-block" }}>Acceder al curso →</Link>}
          </div>

          <p style={{ color: "var(--texto-suave)", fontSize: 14 }}>
            ¿Algún problema? Escríbeme a{" "}
            <a href="mailto:info@jorgelorenzo.coach" style={{ color: "var(--oro)" }}>info@jorgelorenzo.coach</a> y te lo soluciono.
          </p>
        </div>
      </div>
      <Footer />
    </>
  );
}
