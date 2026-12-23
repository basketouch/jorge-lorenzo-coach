// PDF del certificado (A4 apaisado), dibujado con pdf-lib. Mismo contenido que la página pública /certificado/<código>.

import { LineCapStyle, LineJoinStyle, PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { textoCertificado } from "./certificado";

const W = 841.89;
const H = 595.28;
const ORO = rgb(0.604, 0.455, 0.141);
const ORO_CLARO = rgb(0.784, 0.655, 0.278); // oro mate corporativo #C8A747
const BLANCO = rgb(0.965, 0.961, 0.941); // #F6F5F0
const TINTA = rgb(0.1, 0.1, 0.1);
const SUAVE = rgb(0.36, 0.36, 0.36);
const PAPEL = rgb(0.984, 0.973, 0.945);
const BANDA = rgb(0.09, 0.09, 0.09); // negro carbón #171717

export type DatosCertificado = {
  cursoId?: number;
  ficha?:import('./certificado').Ficha;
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


/** Mosca del Laboratorio (matraz con balón), versión blanco y oro, sobre un círculo negro carbón con aro dorado. */
function dibujarMosca(page: PDFPage, cx: number, cy: number, radio: number) {
  page.drawCircle({ x: cx, y: cy, size: radio, color: BANDA, borderColor: ORO_CLARO, borderWidth: 1.8 });
  const s = (radio * 1.6) / 256; // el símbolo ocupa casi todo el círculo
  const opciones = (extra: object) => ({ x: cx - 128 * s, y: cy + 128 * s, scale: s, ...extra });
  const trazo = (ancho: number) => ({ borderColor: BLANCO, borderWidth: ancho, borderLineCap: LineCapStyle.Round, borderLineJoin: LineJoinStyle.Round });
  // líquido
  page.drawSvgPath("M55 202Q76 197 93 205Q127 218 161 204Q181 197 201 203L210 220H46Z", opciones({ color: ORO_CLARO, borderWidth: 0 }));
  // matraz
  page.drawSvgPath(
    "M98 28H158Q165 28 165 35Q165 42 155 42V91L218 210Q228 230 206 230H50Q28 230 38 210L101 91V42Q91 42 91 35Q91 28 98 28Z",
    opciones(trazo(9)),
  );
  page.drawSvgPath("M155 62H137M155 79H142", opciones(trazo(6)));
  // balón (girado -25º)
  page.drawSvgPath("M 87 155 A 41 41 0 1 0 169 155 A 41 41 0 1 0 87 155 Z", opciones(trazo(5)));
  page.drawSvgPath(
    "M 90.84 172.33 L 165.16 137.67 M 110.67 117.84 L 145.33 192.16 M 89.46 140.97 C 112.18 144.73 125.70 173.73 113.97 193.54 M 142.03 116.46 C 130.30 136.27 143.82 165.27 166.54 169.03",
    opciones(trazo(5)),
  );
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
  const t = textoCertificado(d.minutosVideo, d.cursoId, d.ficha);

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

  // Mosca corporativa (arriba a la derecha)
  if (!d.ficha && d.cursoId !== 6) dibujarMosca(page, W - 92, 470, 28);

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
  if (d.cursoId === 6) {
    textoCentrado(t.encabezado, 334, sans, 13);
    textoCentrado(t.curso + ",", 314, sansNegrita, 14);
    textoCentrado(t.descripcion, 294, sans, 13);
  } else {
    const parrafo = `${t.encabezado} ${t.curso}, ${t.descripcion}`;
    const lineas = partirLineas(parrafo, sans, 13, 560);
    lineas.forEach((l, i) => textoCentrado(l, 332 - i * 18, sans, 13));
  }

  // Tres datos clave
  const margen = 70;
  const gap = 18;
  const ancho = (W - margen * 2 - gap * 2) / 3;
  const fecha = new Date(d.emitidoEn).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
  const datos: [string, string][] = [
    ["DURACIÓN TOTAL", t.totalLabel],
    ["CONTENIDO", t.contenido],
    ["EMITIDO EL", fecha],
  ];
  datos.forEach(([etiqueta, valor], i) => {
    const x = margen + i * (ancho + gap);
    page.drawLine({ start: { x, y: 270 }, end: { x: x + ancho, y: 270 }, thickness: 1.5, color: ORO });
    texto(etiqueta, x, 256, sansNegrita, 8, SUAVE);
    texto(valor, x, 238, sansNegrita, 15, TINTA);
  });

  // Ficha
  const ficha: [string, string][] = [["Modalidad:", t.modalidad]];
  if(t.clase) ficha.push(["Clase individual:", t.clase]);
  ficha.push(["Emite:", t.emite]);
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
