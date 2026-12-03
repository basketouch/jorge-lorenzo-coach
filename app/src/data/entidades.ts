// Entidades colaboradoras del programa institucional.
// Cada entrada genera su landing en /entidades/[slug].
// Maqueta: de momento solo hay una entidad de ejemplo, sin pago real.
export type Entidad = {
  slug: string;
  nombre: string;
  // Ruta pública del logo (por ejemplo /entidades/mi-federacion.png). Sin logo, la página muestra un hueco.
  logo?: string;
};

export const entidades: Entidad[] = [
  { slug: "ejemplo", nombre: "Federación de Ejemplo" },
];

// Fin de la colaboración de esta temporada.
export const COLABORACION_HASTA = "31 de agosto de 2027";
export const PRECIO_PUBLICO = "249,99€";
export const PRECIO_ENTIDAD = "199,99€";
