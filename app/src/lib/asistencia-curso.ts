export type Edicion = {
  cursoId: number;
  nombre: string;
  sesiones: { id: number; fecha: string; minutos: number }[];
  directo: number;
  grabacion: number;
};

export function definirEdicion(e: Edicion) {
  const valido = (n: number) => Number.isSafeInteger(n) && n > 0;
  if (!valido(e.cursoId) || !e.nombre.trim() || !e.sesiones.length ||
      ![e.directo,e.grabacion].every(n => valido(n) && n <= 100) ||
      new Set(e.sesiones.map(s => s.id)).size !== e.sesiones.length ||
      e.sesiones.some(({id,fecha,minutos},i) => !valido(id) || !valido(minutos) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(Date.parse(fecha)) ||
        new Date(fecha).toISOString().slice(0,10) !== fecha ||
        (i > 0 && fecha < e.sesiones[i-1].fecha))) throw Error("Edición de curso inválida");
  return e;
}

export function fechaSesion(fecha: string, corta = false) {
  const dia = new Date(fecha);
  const texto = dia.toLocaleDateString("es-ES", corta
    ? {day:"numeric",month:"short",timeZone:"UTC"}
    : {weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
  return texto.charAt(0).toUpperCase()+texto.slice(1).replace(",", "").replace(/\.$/,"");
}

export function acreditada(e: Edicion, vivo: number|null, grabado: number|null, manual: boolean) {
  return manual || (vivo ?? 0) >= e.directo || (grabado ?? 0) >= e.grabacion;
}

// Cada edición usa su propio curso y lecciones. Nunca compartir IDs entre convocatorias.
export function validarCambio(e: Edicion, inscritos: string[], form: FormData) {
  const user_id = form.get("alumno");
  const leccion_id = Number(form.get("sesion"));
  const accion = form.get("accion");
  if (typeof user_id !== "string" || !inscritos.includes(user_id) ||
      !e.sesiones.some(s => s.id === leccion_id) ||
      (accion !== "marcar" && accion !== "quitar")) return null;
  return {user_id, leccion_id, accion};
}
