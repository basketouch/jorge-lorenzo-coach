import type { Metadata } from "next";
import Link from "next/link";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase-admin";
import Footer from "@/components/Footer";
import MetaPurchaseThanks from "@/components/MetaPurchaseThanks";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gracias por tu compra — Jorge Lorenzo",
  robots: { index: false, follow: false },
};

type Pago = { sessionId: string; value: number | null; currency: string; live: boolean; accessReady: boolean };

/** Lee de Stripe el importe de un pago ya cobrado para enviarlo a Meta. Si algo falla, no se envía nada. */
async function leerPago(sessionId: string | undefined): Promise<Pago | null> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) return null;
  try {
    const session = await new Stripe(process.env.STRIPE_SECRET_KEY).checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid" || session.status !== "complete" || session.mode !== "payment") return null;
    const {data: compra} = await createAdminClient().from("compras").select("id").eq("stripe_session_id",sessionId).maybeSingle();
    return {
      sessionId,
      live: session.livemode,
      accessReady: Boolean(compra),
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
            {pago?.accessReady ? "El acceso a tu curso ya está registrado." : pago ? "El pago está confirmado. Si has comprado una formación, el acceso se registrará tras la validación del pago." : "No podemos confirmar el pago desde esta página. Si ya lo has realizado, revisa el justificante de Stripe o vuelve a intentarlo en unos instantes."}
          </p>

          <div style={{ textAlign: "left", background: "var(--oscuro)", border: "1px solid var(--borde)", borderRadius: 12, padding: "24px 24px 8px", marginBottom: 24 }}>
            <p style={{ fontWeight: 700, marginBottom: 12 }}>Qué hacer ahora</p>
            <ol style={{ paddingLeft: 20, lineHeight: 1.7, color: "var(--texto-suave)", marginBottom: 16 }}>
              <li>Si ya tenías cuenta, accede con tu correo y contraseña.</li>
              <li>Si es tu primera compra, usa «¿Olvidaste tu contraseña?» con el mismo correo del pago.</li>
              <li>Cuando esté disponible la confirmación de tu formación, comprueba también las carpetas de spam y promociones.</li>
            </ol>
          </div>

          <div style={{ textAlign: "left", background: "var(--oscuro)", border: "1px solid var(--borde)", borderRadius: 12, padding: "24px 24px 20px", marginBottom: 32 }}>
            <p style={{ fontWeight: 700, marginBottom: 8 }}>Accede con tu cuenta</p>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.6, marginBottom: 12 }}>
              Entra en el acceso, pulsa <strong style={{ color: "var(--texto)" }}>«¿Olvidaste tu contraseña?»</strong> y pon el mismo
              email con el que has pagado. Podrás solicitar un enlace para crear tu contraseña. Si ya tenías cuenta, inicia sesión con tu
              contraseña de siempre.
            </p>
            <Link href="/login" className="btn-primary" style={{ display: "inline-block" }}>Ir al acceso →</Link>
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
