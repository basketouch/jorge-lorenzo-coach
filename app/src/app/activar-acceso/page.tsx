import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import NavBar from "@/components/NavBar";
import LoginForm from "../login/LoginForm";

export const metadata = { title: "Accede a tu curso — Jorge Lorenzo", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ActivarAcceso() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/cuenta");
  return (
    <>
      <NavBar />
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "120px 24px 60px" }}>
        <div style={{ width: "100%", maxWidth: 450 }}>
          <p className="section-label" style={{ textAlign: "center" }}>Área privada</p>
          <h2 style={{ textAlign: "center", marginBottom: 16 }}>Accede a tu curso</h2>
          <p style={{ textAlign: "center", color: "var(--texto-suave)", marginBottom: 24 }}>Si ya tienes cuenta, inicia sesión con tu contraseña habitual.</p>
          <div style={{ background: "var(--card)", border: "1px solid var(--borde)", borderRadius: 10, padding: 28 }}>
            <Suspense><LoginForm activation /></Suspense>
          </div>
          <p style={{ textAlign: "center", color: "var(--texto-suave)", fontSize: 13, marginTop: 20 }}>¿Necesitas ayuda? <a href="mailto:info@jorgelorenzo.coach" style={{ color: "var(--oro)" }}>info@jorgelorenzo.coach</a></p>
        </div>
      </main>
    </>
  );
}
