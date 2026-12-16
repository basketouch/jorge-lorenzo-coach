// PDF del certificado (A4 apaisado), dibujado con pdf-lib. Mismo contenido que la página pública /certificado/<código>.

import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { textoCertificado } from "./certificado";

const W = 841.89;
const H = 595.28;
const ORO = rgb(0.604, 0.455, 0.141);
const ORO_CLARO = rgb(0.886, 0.753, 0.431);
const TINTA = rgb(0.1, 0.1, 0.1);
const SUAVE = rgb(0.36, 0.36, 0.36);
const PAPEL = rgb(0.984, 0.973, 0.945);
const BANDA = rgb(0.078, 0.086, 0.106);

export type DatosCertificado = {
  nombre: string;
  codigo: string;
  minutosVideo: number;
  minutosSesion: number;
  emitidoEn: string;
  url: string;
};

/** Quita los caracteres que la fuente estándar del PDF no puede escribir (emojis, alfabetos raros). */
function limpiar(texto: string, font: PDFFont): string {
  return [...texto]
    .filter((c) => {
      try {
        font.encodeText(c);
        return true;
      } catch {
        return false;
      }
    })
    .join("");
}

function centrado(texto: string, font: PDFFont, size: number) {
  return (W - font.widthOfTextAtSize(texto, size)) / 2;
}

function partirLineas(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(" ")) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(prueba, size) > ancho && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/** Estrella de cinco puntas centrada en (cx, cy). */
function estrella(cx: number, cy: number, r: number): string {
  const puntos: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radio = i % 2 === 0 ? r : r * 0.42;
    const ang = (Math.PI / 5) * i - Math.PI / 2;
    puntos.push(`${(cx + radio * Math.cos(ang)).toFixed(2)} ${(cy - radio * Math.sin(ang)).toFixed(2)}`);
  }
  // pdf-lib dibuja los paths SVG con el eje Y hacia abajo desde el origen de la página (arriba a la izquierda).
  return `M ${puntos.join(" L ")} Z`;
}

export async function generarCertificadoPdf(d: DatosCertificado): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Certificado de formación completada");
  pdf.setAuthor("Jorge Lorenzo");
  pdf.setSubject(`Certificado ${d.codigo}`);
  const page = pdf.addPage([W, H]);

  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifCursiva = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansNegrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const t = textoCertificado(d.minutosVideo, d.minutosSesion);

  const texto = (s: string, x: number, y: number, font: PDFFont, size: number, color = TINTA) =>
    page.drawText(limpiar(s, font), { x, y, font, size, color });
  const textoCentrado = (s: string, y: number, font: PDFFont, size: number, color = TINTA) => {
    const limpio = limpiar(s, font);
    page.drawText(limpio, { x: centrado(limpio, font, size), y, font, size, color });
  };
  const derecha = (s: string, xDer: number, y: number, font: PDFFont, size: number, color = SUAVE) => {
    const limpio = limpiar(s, font);
    page.drawText(limpio, { x: xDer - font.widthOfTextAtSize(limpio, size), y, font, size, color });
  };
  const estrellaEn = (cx: number, cy: number, r: number) =>
    page.drawSvgPath(estrella(cx, H - cy, r), { x: 0, y: H, color: ORO, borderWidth: 0 });

  // Papel y marcos
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPEL });
  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: ORO, borderWidth: 1 });
  page.drawRectangle({ x: 28, y: 28, width: W - 56, height: H - 56, borderColor: ORO, borderWidth: 2 });

  // Banda superior
  page.drawRectangle({ x: 28, y: 523, width: W - 56, height: 44, color: BANDA });
  texto("JORGE LORENZO COACH", 54, 541, sansNegrita, 9, ORO_CLARO);
  derecha(t.curso.toUpperCase(), W - 54, 541, sansNegrita, 9, ORO_CLARO);

  // Sello con estrella (arriba a la derecha)
  page.drawCircle({ x: W - 90, y: 478, size: 24, borderColor: ORO, borderWidth: 1.5 });
  estrellaEn(W - 90, 478, 12);

  // Título
  textoCentrado("CERTIFICADO", 492, sansNegrita, 11, ORO);
  textoCentrado("de formación completada", 454, serif, 34);
  page.drawLine({ start: { x: W / 2 - 100, y: 436 }, end: { x: W / 2 - 14, y: 436 }, thickness: 1, color: ORO });
  page.drawLine({ start: { x: W / 2 + 14, y: 436 }, end: { x: W / 2 + 100, y: 436 }, thickness: 1, color: ORO });
  estrellaEn(W / 2, 436, 6);

  // Nombre
  textoCentrado("Se certifica que", 410, sans, 12, SUAVE);
  const nombre = limpiar(d.nombre, serif);
  let tam = 40;
  while (serif.widthOfTextAtSize(nombre, tam) > 600 && tam > 18) tam -= 1;
  const xNombre = centrado(nombre, serif, tam);
  page.drawText(nombre, { x: xNombre, y: 368, font: serif, size: tam, color: ORO });
  const anchoNombre = serif.widthOfTextAtSize(nombre, tam);
  page.drawLine({ start: { x: W / 2 - anchoNombre / 2 - 20, y: 358 }, end: { x: W / 2 + anchoNombre / 2 + 20, y: 358 }, thickness: 0.8, color: ORO });

  // Descripción
  const parrafo = `ha completado todos los vídeos de ${t.curso}, ${t.descripcion}`;
  const lineas = partirLineas(parrafo, sans, 13, 560);
  lineas.forEach((l, i) => textoCentrado(l, 332 - i * 18, sans, 13));

  // Tres datos clave
  const margen = 70;
  const gap = 18;
  const ancho = (W - margen * 2 - gap * 2) / 3;
  const fecha = new Date(d.emitidoEn).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
  const datos: [string, string][] = [
    ["DURACIÓN TOTAL", t.totalLabel],
    ["CONTENIDO", "52 vídeos · 9 capítulos"],
    ["EMITIDO EL", fecha],
  ];
  datos.forEach(([etiqueta, valor], i) => {
    const x = margen + i * (ancho + gap);
    page.drawLine({ start: { x, y: 270 }, end: { x: x + ancho, y: 270 }, thickness: 1.5, color: ORO });
    texto(etiqueta, x, 256, sansNegrita, 8, SUAVE);
    texto(valor, x, 238, sansNegrita, 15, TINTA);
  });

  // Ficha
  const ficha: [string, string][] = [
    ["Modalidad:", t.modalidad],
    ["Duración:", t.duracion],
    ["Emite:", t.emite],
  ];
  ficha.forEach(([etiqueta, valor], i) => {
    const y = 205 - i * 16;
    texto(etiqueta, margen, y, sansNegrita, 10.5);
    texto(valor, margen + sansNegrita.widthOfTextAtSize(etiqueta, 10.5) + 6, y, sans, 10.5, rgb(0.23, 0.23, 0.23));
  });

  // Pie: firma, código y QR
  page.drawLine({ start: { x: margen, y: 140 }, end: { x: W - margen, y: 140 }, thickness: 0.6, color: rgb(0.85, 0.82, 0.75) });
  texto("Jorge Lorenzo", margen, 104, serifCursiva, 26);
  texto("Autor y director de la formación", margen, 88, sans, 9, SUAVE);

  const qr = QRCode.create(d.url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const tamQr = 64;
  const paso = tamQr / n;
  const xQr = W - margen - tamQr;
  const yQr = 60;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) {
        page.drawRectangle({ x: xQr + c * paso, y: yQr + (n - 1 - r) * paso, width: paso + 0.2, height: paso + 0.2, color: TINTA });
      }
    }
  }
  derecha(`Nº ${d.codigo}`, xQr - 14, 104, sansNegrita, 9.5);
  derecha(`Verificar en ${d.url.replace("https://", "")}`, xQr - 14, 90, sans, 9);

  return pdf.save();
}
