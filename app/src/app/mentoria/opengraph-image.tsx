import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Mentorías online de Jorge Lorenzo";
export const dynamic = "force-dynamic";

const siteUrl = "https://www.jorgelorenzo.coach";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        overflow: "hidden",
        background: "#111218",
        color: "#f4efe5",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <img
        src={`${siteUrl}/fotos/mentorias-social-texture.png`}
        alt=""
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.8 }}
      />
      <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(90deg, rgba(12,13,15,.98) 0%, rgba(12,13,15,.84) 53%, rgba(12,13,15,.12) 100%)" }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: "54px 64px" }}>
        <div style={{ display: "flex", fontSize: 24, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase" }}>
          Jorge <span style={{ color: "#d5b254", marginLeft: 10 }}>Lorenzo</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 710 }}>
          <div style={{ display: "flex", color: "#d5b254", fontSize: 19, fontWeight: 800, letterSpacing: 3, textTransform: "uppercase" }}>Sesiones individuales · online</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 24, fontSize: 64, fontWeight: 700, letterSpacing: -3.5, lineHeight: 1.04 }}>
            <span>Una sesión para ordenar,</span>
            <span>decidir y avanzar.</span>
          </div>
        </div>
        <div style={{ display: "flex", color: "#d8d3c8", fontSize: 24, fontWeight: 600 }}>Sesiones individuales online · Hora de Madrid</div>
      </div>
    </div>,
    size,
  );
}
