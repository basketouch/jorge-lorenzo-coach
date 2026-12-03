import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { entidades } from "@/data/entidades";

// Imagen al compartir el enlace de una colaboración (WhatsApp, Instagram, X…): logo de la entidad junto a Jorge Lorenzo.
export const alt = "El Laboratorio del Entrenador · Condiciones especiales para colaboraciones";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// El generador de imágenes solo lee PNG y JPEG: el resto (webp) se convierte antes. Devuelve también las proporciones,
// porque necesita el ancho y el alto explícitos.
async function cargarLogo(ruta: string): Promise<{ uri: string; ancho: number; alto: number } | null> {
  try {
    const sharp = (await import("sharp")).default;
    const archivo = path.join(process.cwd(), "public", ruta.replace(/^\//, ""));
    const png = await sharp(await readFile(archivo)).png().toBuffer();
    const meta = await sharp(png).metadata();
    const alto = 130;
    const ancho = Math.min(480, Math.round((alto * (meta.width ?? alto)) / (meta.height ?? alto)));
    return { uri: `data:image/png;base64,${png.toString("base64")}`, ancho, alto };
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entidad = entidades.find((e) => e.slug === slug);
  const corto = entidad?.nombreCorto ?? entidad?.nombre ?? "";
  const logo = entidad?.logo ? await cargarLogo(entidad.logo) : null;
  const titular = entidad ? (entidad.titular ?? `para los miembros de ${corto}.`) : "";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#090909", color: "#f7f4ec", padding: "56px 72px", borderLeft: "14px solid #d8b33f" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          {logo ? (
            <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
              <div style={entidad?.logoSinFondo ? { display: "flex" } : { display: "flex", background: "#fff", borderRadius: 16, padding: "12px 22px" }}>
                <img src={logo.uri} alt="" width={logo.ancho} height={logo.alto} />
              </div>
              {entidad?.nombreJuntoAlLogo && <div style={{ display: "flex", fontSize: 40, fontWeight: 800 }}>{entidad.nombre}</div>}
            </div>
          ) : (
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>{entidad?.nombre}</div>
          )}
          <div style={{ display: "flex", fontSize: 54, color: "#77736a" }}>×</div>
          <div style={{ display: "flex", fontSize: 40, letterSpacing: 6, fontWeight: 700, color: "#aaa79f" }}>
            JORGE&nbsp;<span style={{ color: "#d8b33f" }}>LORENZO</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 30, letterSpacing: 6, fontWeight: 700, color: "#d8b33f" }}>EL LABORATORIO DEL ENTRENADOR · 25/26</div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, lineHeight: 1.06, marginTop: 18 }}>Condiciones especiales</div>
          <div style={{ display: "flex", fontSize: 72, fontWeight: 800, lineHeight: 1.06, color: "#d8b33f" }}>{titular}</div>
        </div>
        <div style={{ display: "flex", fontSize: 34, color: "#bcb8af" }}>Condiciones para miembros · jorgelorenzo.coach</div>
      </div>
    ),
    { ...size },
  );
}
