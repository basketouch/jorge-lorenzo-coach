import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase-admin";
import { textoCertificado } from "@/lib/certificado";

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
    .select("ficha_edicion, curso_id, codigo, nombre, minutos_video, minutos_sesion, emitido_en, revocado")
    .eq("codigo", codigo.toUpperCase())
    .maybeSingle();
  if (!cert) notFound();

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

  const t = textoCertificado(cert.minutos_video, cert.curso_id, cert.ficha_edicion);
  const url = `${SITIO}/certificado/${cert.codigo}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#1a1a1a", light: "#0000" } });

  const gold = "#9a7424";
  const ink = "#1a1a1a";
  const soft = "#5c5c5c";
  const celda = { borderTop: `2px solid ${gold}`, paddingTop: 6 } as const;
  const etiqueta = { fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: soft } as const;
  const valor = { fontSize: "clamp(13px, 1.7vw, 17px)", fontWeight: 600 } as const;

  return (
    <main className="cert-page">
      <style>{`
        .cert-page { min-height: 100vh; background: #0a0a0a; padding: 32px 16px 56px; display: flex; flex-direction: column; align-items: center; gap: 20px; }
        .cert-hoja { width: 100%; max-width: 1000px; background: #fbf8f1; color: ${ink}; padding: 10px; box-sizing: border-box; }
        .cert-serif { font-family: Georgia, 'Times New Roman', serif; }
        @media (max-width: 720px) { .cert-datos { grid-template-columns: 1fr !important; } .cert-sello { display: none !important; } }
      `}</style>

      <div className="cert-hoja">
        <div style={{ border: `1px solid ${gold}`, padding: 4 }}>
          <div style={{ border: `2px solid ${gold}`, paddingBottom: 22, position: "relative" }}>
            <div style={{ background: "#171717", color: "#C8A747", display: "flex", justifyContent: "space-between", gap: 12, padding: "14px 28px", fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase" }}>
              <span>Jorge Lorenzo Coach</span>
              <span style={{ textAlign: "right" }}>{t.curso}</span>
            </div>

            <div className="cert-sello" style={{ position: "absolute", right: 30, top: 66, width: 58, height: 58, borderRadius: "50%", background: "#171717", border: "2px solid #C8A747", display: "flex", alignItems: "center", justifyContent: "center" }} aria-hidden="true">
              {cert.ficha_edicion || cert.curso_id === 6 ? <strong style={{color:"#d5b654"}}>JL</strong> : <svg width="38" height="38" viewBox="0 0 256 256" fill="none" strokeLinejoin="round" strokeLinecap="round">
                <path d="M55 202Q76 197 93 205Q127 218 161 204Q181 197 201 203L210 220H46Z" fill="#C8A747" />
                <path d="M98 28H158Q165 28 165 35Q165 42 155 42V91L218 210Q228 230 206 230H50Q28 230 38 210L101 91V42Q91 42 91 35Q91 28 98 28Z" stroke="#F6F5F0" strokeWidth="9" />
                <path d="M155 62H137M155 79H142" stroke="#F6F5F0" strokeWidth="6" />
                <g stroke="#F6F5F0" strokeWidth="5" transform="rotate(-25 128 155)">
                  <circle cx="128" cy="155" r="41" />
                  <path d="M87 155H169M128 114V196M99 126C118 139 118 171 99 184M157 126C138 139 138 171 157 184" />
                </g>
              </svg>}
            </div>

            <div style={{ textAlign: "center", padding: "26px 36px 0" }}>
              <div style={{ fontSize: 12, letterSpacing: "0.3em", textTransform: "uppercase", color: gold, fontWeight: 600 }}>Certificado</div>
              <h1 className="cert-serif" style={{ fontSize: "clamp(24px, 4vw, 40px)", fontWeight: 400, margin: "4px 0 0", color: ink, letterSpacing: 0 }}>de formación completada</h1>
              <div style={{ display: "flex", alignItems: "center", gap: 12, justifyContent: "center", margin: "14px 0 10px" }} aria-hidden="true">
                <span style={{ height: 1, width: 80, background: gold }} />
                <span style={{ color: gold, fontSize: 14 }}>★</span>
                <span style={{ height: 1, width: 80, background: gold }} />
              </div>
              <p style={{ fontSize: 13, color: soft, margin: "0 0 4px" }}>Se certifica que</p>
              <p className="cert-serif" style={{ fontSize: "clamp(26px, 4.4vw, 44px)", color: gold, margin: 0, display: "inline-block", borderBottom: `1px solid ${gold}`, padding: "0 28px 4px", maxWidth: "100%", overflowWrap: "anywhere" }}>
                {cert.nombre}
              </p>
              <p style={{ fontSize: "clamp(13px, 1.5vw, 16px)", lineHeight: 1.6, maxWidth: 640, margin: "16px auto 0", color: ink }}>
                {t.encabezado} <strong style={{ fontWeight: cert.curso_id === 6 ? 700 : 600 }}>{t.curso}</strong>, {t.descripcion}
              </p>
            </div>

            <div className="cert-datos" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 18, margin: "22px 36px 0" }}>
              <div style={celda}><div style={etiqueta}>Duración total</div><div style={valor}>{t.totalLabel}</div></div>
              <div style={celda}><div style={etiqueta}>Contenido</div><div style={valor}>{t.contenido}</div></div>
              <div style={celda}><div style={etiqueta}>Emitido el</div><div style={valor}>{fecha(cert.emitido_en)}</div></div>
            </div>

            <div style={{ fontSize: 13, lineHeight: 1.8, color: "#3a3a3a", margin: "18px 36px 0" }}>
              <div><strong style={{ fontWeight: 600 }}>Modalidad:</strong> {t.modalidad}</div>
              {t.clase && <div><strong style={{ fontWeight: 600 }}>Clase individual:</strong> {t.clase}</div>}
              <div><strong style={{ fontWeight: 600 }}>Emite:</strong> {t.emite}</div>
            </div>

            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, margin: "20px 36px 0", paddingTop: 14, borderTop: "1px solid #d9d2c0" }}>
              <div>
                <div className="cert-serif" style={{ fontSize: "clamp(22px, 2.8vw, 30px)", fontStyle: "italic", lineHeight: 1 }}>Jorge Lorenzo</div>
                <div style={{ fontSize: 11, color: soft, marginTop: 4 }}>Autor y director de la formación</div>
              </div>
              <div style={{ textAlign: "right", fontSize: 11, color: soft, lineHeight: 1.7 }}>
                <div>Nº {cert.codigo}</div>
                <div>Verificar en {url.replace("https://", "")}</div>
              </div>
              <div style={{ width: 64, height: 64, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} aria-label="Código QR de verificación" role="img" />
            </div>
          </div>
        </div>
      </div>

      <a href={`/certificado/${cert.codigo}/pdf`} download className="btn-primary" style={{ display: "inline-block" }}>
        Descargar PDF
      </a>
    </main>
  );
}
