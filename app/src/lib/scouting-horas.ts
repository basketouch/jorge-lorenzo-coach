export const fechas = ["Domingo 17 de enero", "Miércoles 20 de enero", "Domingo 24 de enero"];
export const opciones = [[18,19,20],[19,20,21],[18,19,20]];
export const cierre = Date.parse("2027-01-10T00:00:00+01:00");
export const tramo = (h:number) => h + ":00–" + (h+2) + ":00";
export const resumen = (horas:number[]) => fechas.map((fecha,i)=>fecha+" · "+tramo(horas[i]));
export function leerRespuesta(data:FormData) {
  return opciones.map((fila,i)=>{
    const values=data.getAll("s"+i);
    if(values.length===1 && values[0]==="libre") return 0;
    if(!values.length || values.some(v=>!fila.map(String).includes(String(v)))) return -1;
    return fila.reduce((mask,h,k)=>values.includes(String(h)) ? mask | (1<<k) : mask,0);
  });
}
export function contar(votos:number[][],i:number) {
  return opciones[i].map((_,k)=>votos.filter(v=>v[i] & (1<<k)).length);
}
