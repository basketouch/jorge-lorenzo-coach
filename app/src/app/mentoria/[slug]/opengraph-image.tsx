import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const siteUrl = "https://www.jorgelorenzo.coach";

const cards = {
  "mentoria-entrenadores": {
    eyebrow: "Para entrenadores · sesión online",
    titleLines: ["Decisiones claras", "para tu equipo."],
    detail: "Estrategia, scouting y diseño de entrenamiento.",
    image: `${siteUrl}/fotos/jorge-formacion-fiba.jpeg`,
  },
  "mentoria-jugadores": {
    eyebrow: "Para jugadores · sesión de vídeo",
    titleLines: ["Analiza tu vídeo.", "Decide mejor."],
    detail: "Una conversación útil para entender tu juego y avanzar en pista.",
    image: `${siteUrl}/fotos/mentoria-jugadores-social.png`,
  },
  "mentoria-profesionales": {
    eyebrow: "Para profesionales · sesión individual",
    titleLines: ["Claridad para tu", "siguiente paso."],
    detail: "Una conversación para ordenar retos y tomar decisiones con más criterio.",
    image: "https://otsbpiukzftacmvmkajy.supabase.co/storage/v1/object/public/mentoria-imagenes/c28ce7f4-7286-477d-85eb-6eb623747e5f/47839b83-7756-4437-8bbb-ace0e31b69d4.jpg",
  },
} as const;

export default async function OpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = cards[slug as keyof typeof cards] ?? cards["mentoria-entrenadores"];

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
      <img src={card.image} alt="" style={{ position: "absolute", right: 0, width: "54%", height: "100%", objectFit: "cover" }} />
      <div style={{ position: "absolute", inset: 0, display: "flex", background: "linear-gradient(90deg, #121319 0%, #121319 42%, rgba(18,19,25,.86) 57%, rgba(18,19,25,.08) 100%)" }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: "54px 64px" }}>
        <div style={{ display: "flex", fontSize: 24, fontWeight: 800, letterSpacing: 2, textTransform: "uppercase" }}>
          Jorge <span style={{ color: "#d5b254", marginLeft: 10 }}>Lorenzo</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 470 }}>
          <div style={{ display: "flex", color: "#d5b254", fontSize: 18, fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase" }}>{card.eyebrow}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, fontSize: 55, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.03 }}>{card.titleLines.map((line) => <span key={line}>{line}</span>)}</div>
          <div style={{ display: "flex", marginTop: 22, color: "#d8d3c8", fontSize: 21, lineHeight: 1.32 }}>{card.detail}</div>
        </div>
        <div style={{ display: "flex", color: "#f4efe5", fontSize: 19, fontWeight: 700 }}>jorgelorenzo.coach</div>
      </div>
    </div>,
    size,
  );
}
