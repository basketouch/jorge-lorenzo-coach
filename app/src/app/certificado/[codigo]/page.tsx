import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase-admin";
import { formatMinutos } from "@/lib/certificado";
import BotonDescargar from "./BotonDescargar";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Certificado de formación completada | Jorge Lorenzo",
  robots: { index: false, follow: false },
};

const SITIO = "https://www.jorgelorenzo.coach";

function fecha(iso: string) {
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
}

export default async function CertificadoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (!/^[A-Z0-9]{10}$/i.test(codigo)) notFound();

  const admin = createAdminClient();
  const { data: cert } = await admin
    .from("certificados")
    .select("codigo, nombre, minutos_video, minutos_sesion, umbral_visionado, emitido_en, actualizado_en, revocado, cursos(titulo)")
    .eq("codigo", codigo.toUpperCase())
    .maybeSingle();
  if (!cert) notFound();

  const curso = (Array.isArray(cert.cursos) ? cert.cursos[0] : cert.cursos) as { titulo: string } | null;
  const total = cert.minutos_video + cert.minutos_sesion;
  const url = `${SITIO}/certificado/${cert.codigo}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#1a1a1a", light: "#0000" } });

  if (cert.revocado) {
    return (
      <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>Certificado anulado</h1>
          <p style={{ color: "var(--texto-suave)" }}>El certificado {cert.codigo} ya no es válido.</p>
        </div>
      </main>
    );
  }

  const gold = "#9a7424";
  const ink = "#1a1a1a";
  const soft = "#5c5c5c";

  return (
    <main className="cert-page">
      <style>{`
        .cert-page { min-height: 100vh; background: #0a0a0a; padding: 32px 16px 56px; display: flex; flex-direction: column; align-items: center; gap: 20px; }
        .cert-hoja { width: 100%; max-width: 1000px; aspect-ratio: 297 / 210; background: #fbf8f1; color: ${ink}; padding: 14px; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .cert-marco { height: 100%; border: 2px solid ${gold}; padding: 3.2% 5%; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; }
        .cert-serif { font-family: Georgia, 'Times New Roman', serif; }
        .no-print { }
        @media (max-width: 720px) { .cert-hoja { aspect-ratio: auto; } .cert-marco { gap: 18px; } }
        @page { size: A4 landscape; margin: 0; }
        @media print {
          .cert-page { background: #fff; padding: 0; min-height: 0; }
          .cert-hoja { max-width: none; width: 297mm; height: 210mm; aspect-ratio: auto; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="cert-hoja">
        <div className="cert-marco">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", color: soft }}>Jorge Lorenzo Coach</span>
            <span style={{ width: 46, height: 46, borderRadius: "50%", border: `2px solid ${gold}`, color: gold, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }} aria-hidden="true">★</span>
          </div>

          <div style={{ textAlign: "center" }}>
            <h1 className="cert-serif" style={{ fontSize: "clamp(22px, 3.6vw, 36px)", fontWeight: 400, margin: 0, color: ink, letterSpacing: 0 }}>
              Certificado de formación completada
            </h1>
            <p style={{ fontSize: 13, color: soft, margin: "18px 0 6px" }}>Se certifica que</p>
            <p className="cert-serif" style={{ fontSize: "clamp(24px, 4vw, 40px)", color: gold, margin: 0, display: "inline-block", borderBottom: `1px solid ${gold}`, padding: "0 28px 4px" }}>
              {cert.nombre}
            </p>
            <p style={{ fontSize: "clamp(13px, 1.5vw, 16px)", lineHeight: 1.6, maxWidth: 640, margin: "16px auto 0", color: ink }}>
              ha completado todos los vídeos de <strong style={{ fontWeight: 600 }}>{curso?.titulo ?? "El Laboratorio del Entrenador 25/26"}</strong>,
              formación online de baloncesto sobre defensa, ataque, planificación de entrenamientos y scouting.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12, textAlign: "center" }}>
            <div style={{ background: "#f1ecdf", padding: "10px 6px" }}>
              <div style={{ fontSize: "clamp(16px, 2.2vw, 24px)", fontWeight: 600 }}>{formatMinutos(total)}</div>
              <div style={{ fontSize: 11, color: soft }}>de formación</div>
            </div>
            <div style={{ background: "#f1ecdf", padding: "10px 6px" }}>
              <div style={{ fontSize: "clamp(16px, 2.2vw, 24px)", fontWeight: 600 }}>52 vídeos</div>
              <div style={{ fontSize: 11, color: soft }}>en 9 capítulos</div>
            </div>
            <div style={{ background: "#f1ecdf", padding: "10px 6px" }}>
              <div style={{ fontSize: "clamp(16px, 2.2vw, 24px)", fontWeight: 600 }}>{fecha(cert.emitido_en)}</div>
              <div style={{ fontSize: 11, color: soft }}>fecha de emisión</div>
            </div>
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, borderTop: "1px solid #d9d2c0", paddingTop: 12 }}>
              <div>
                <div className="cert-serif" style={{ fontSize: "clamp(20px, 2.6vw, 28px)", fontStyle: "italic", lineHeight: 1 }}>Jorge Lorenzo</div>
                <div style={{ fontSize: 11, color: soft, marginTop: 4 }}>Autor y director de la formación</div>
              </div>
              <div style={{ textAlign: "right", fontSize: 11, color: soft, lineHeight: 1.7 }}>
                <div>Nº {cert.codigo}</div>
                <div>Verificar en {url.replace("https://", "")}</div>
              </div>
              <div style={{ width: 64, height: 64, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} aria-label="Código QR de verificación" role="img" />
            </div>
            <p style={{ fontSize: 10.5, color: soft, textAlign: "center", margin: "10px 0 0", lineHeight: 1.5 }}>
              {cert.minutos_sesion > 0
                ? `Duración: ${formatMinutos(cert.minutos_video)} de contenido en vídeo y ${formatMinutos(cert.minutos_sesion)} de sesión individual con el autor. `
                : `Duración: ${formatMinutos(cert.minutos_video)} de contenido en vídeo. `}
              Formación online sin evaluación. La finalización se comprueba con el registro de visionado de la plataforma
              (cada vídeo visto al menos al {cert.umbral_visionado} %). Emitido por Basketouch Solutions Spain, SL.
            </p>
          </div>
        </div>
      </div>

      <div className="no-print" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
        <BotonDescargar />
        <span style={{ fontSize: 13, color: "var(--texto-suave)" }}>En la ventana de impresión elige «Guardar como PDF».</span>
      </div>
    </main>
  );
}
