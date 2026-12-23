import type { Metadata } from "next";
import Link from "next/link";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase-admin";
import { LIMITED_KIND } from "@/lib/scouting-capacity";
import Footer from "@/components/Footer";
import MetaPurchaseThanks from "@/components/MetaPurchaseThanks";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gracias por tu compra — Jorge Lorenzo",
  robots: { index: false, follow: false },
};

type Pago = { sessionId: string; value: number | null; currency: string; scouting: boolean; acceso: boolean };

/** Lee de Stripe el importe de un pago ya cobrado para enviarlo a Meta. Si algo falla, no se envía nada. */
async function leerPago(sessionId: string | undefined): Promise<Pago | null> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) return null;
  try {
    const session = await new Stripe(process.env.STRIPE_SECRET_KEY).checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== "paid") return null;
    const scouting = session.metadata?.kind === LIMITED_KIND;
    const {data: compra} = scouting ? await createAdminClient().from("compras").select("id").eq("stripe_session_id",sessionId).maybeSingle() : {data:null};
    return {
      scouting, acceso: !scouting || Boolean(compra),
      sessionId,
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
      {pago && <MetaPurchaseThanks sessionId={pago.sessionId} value={pago.value} currency={pago.currency} />}

      <nav>
        <Link href="/" className="nav-logo">Jorge <span>Lorenzo</span></Link>
        <div className="nav-links">
          <Link href="/login" className="nav-cta">Iniciar sesión</Link>
        </div>
      </nav>

      <div style={{ paddingTop: 64 }}>
        <div className="container" style={{ maxWidth: 640, paddingTop: 48, paddingBottom: 64, textAlign: "center" }}>
          <p style={{ fontSize: 40, marginBottom: 8 }}>✅</p>
          <p className="section-label">{pago ? "Pago completado" : "Estado de la compra"}</p>
          <h1 style={{ marginBottom: 16 }}>Gracias por tu compra</h1>
          <p style={{ color: "var(--texto-suave)", lineHeight: 1.6, marginBottom: 32 }}>
            {pago?.scouting ? (pago.acceso ? "Tu plaza está confirmada. Accede con el correo de la compra." : "Stripe ha confirmado tu pago. Estamos preparando el acceso; puede tardar unos minutos.") : pago ? "Tu acceso ya está activado. Para entrar necesitas crear tu contraseña." : "No hemos podido comprobar el pago todavía. Si has pagado, espera unos minutos y revisa tu correo."}
          </p>

          <div style={{ textAlign: "left", background: "var(--oscuro)", border: "1px solid var(--borde)", borderRadius: 12, padding: "24px 24px 8px", marginBottom: 24 }}>
            <p style={{ fontWeight: 700, marginBottom: 12 }}>Qué hacer ahora</p>
            <ol style={{ paddingLeft: 20, lineHeight: 1.7, color: "var(--texto-suave)", marginBottom: 16 }}>
              <li>
                Abre tu correo: te hemos enviado un mensaje con el asunto{" "}
                <strong style={{ color: "var(--texto)" }}>{pago?.scouting ? "«Tu plaza en Scouting de baloncesto»" : "«Tu acceso a El Laboratorio del Entrenador»"}</strong>. Puede tardar un par de minutos.
              </li>
              <li>{pago?.scouting ? "Entra con el correo de compra y utiliza «¿Olvidaste tu contraseña?» si necesitas crear una." : "Pulsa el botón del correo para crear tu contraseña y entrar."}</li>
              <li>Si no lo ves, mira la carpeta de spam o de promociones.</li>
            </ol>
          </div>

          <div style={{ textAlign: "left", background: "var(--oscuro)", border: "1px solid var(--borde)", borderRadius: 12, padding: "24px 24px 20px", marginBottom: 32 }}>
            <p style={{ fontWeight: 700, marginBottom: 8 }}>¿No te llega el correo, o ya tenías cuenta?</p>
            <p style={{ color: "var(--texto-suave)", lineHeight: 1.6, marginBottom: 12 }}>
              Entra en el acceso, pulsa <strong style={{ color: "var(--texto)" }}>«¿Olvidaste tu contraseña?»</strong> y pon el mismo
              email con el que has pagado. Te llegará un enlace para crear tu contraseña. Si ya tenías cuenta, inicia sesión con tu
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
