export const fechas = ["Domingo 17 de enero", "Miércoles 20 de enero", "Domingo 24 de enero"];
export const opciones = [[18,19,20],[19,20,21],[18,19,20]];
export const cierre = Date.parse("2027-01-10T00:00:00+01:00");
export const tramo = (h:number) => h + ":00–" + (h+2) + ":00";
export const resumen = (horas:number[]) => fechas.map((fecha,i)=>fecha+" · "+tramo(horas[i]));
// Cada opción agrupa los tres días. Conservamos las máscaras por sesión en la base.
export const franjas = opciones[0].map((domingo, i) => ({
  id: String(i + 1),
  mask: 1 << i,
  etiqueta: "Domingos " + tramo(domingo) + " · Miércoles " + tramo(opciones[1][i]),
}));
export const preferencias = [...franjas, {id:"libre", mask:0, etiqueta:"Sin preferencia"}];

export function leerRespuesta(data:FormData) {
  const values = data.getAll("franja");
  const elegida = preferencias.find(f => f.id === values[0]);
  if (values.length !== 1 || !elegida || fechas.some((_,i)=>data.has("s"+i))) return null;
  return fechas.map(()=>elegida.mask);
}
export function seleccion(horas?:number[]) {
  return preferencias.find(f=>horas?.length === fechas.length && horas.every(h=>h===f.mask))?.id;
}
