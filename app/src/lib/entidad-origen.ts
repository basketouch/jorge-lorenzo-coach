import { entidades, type Entidad } from "@/data/entidades";

export function buscarEntidad(slug: unknown): Entidad | undefined {
  return typeof slug === "string" ? entidades.find((e) => e.slug === slug) : undefined;
}

// Textos que ve quien compra con las condiciones de una colaboración. Borrador: conviene que lo revise quien lleve
// la protección de datos antes de ofrecerlo a una colaboración real. No promete reconocimiento de horas: lo decide
// siempre cada entidad.

function nombreConArticulo(entidad: Entidad) {
  const nombre = entidad.nombreCorto ?? entidad.nombre;
  if (entidad.sinArticulo) return { el: nombre, de: `de ${nombre}`, a: `a ${nombre}` };
  const masculino = /club|equipo/i.test(entidad.tipo ?? "");
  return {
    el: (masculino ? "el " : "la ") + nombre,
    de: (masculino ? "del " : "de la ") + nombre,
    a: (masculino ? "al " : "a la ") + nombre,
  };
}

// Frase corta de la página, que lleva un asterisco hacia la nota.
export function avisoCorto(entidad: Entidad): string {
  return `Compras con las condiciones especiales ${nombreConArticulo(entidad).de}`;
}

// Nota a pie de la página (a la que lleva el asterisco).
export function notaHoras(entidad: Entidad): string {
  const n = nombreConArticulo(entidad);
  if (entidad.notaCertificado) {
    return (
      `Al ver los 52 vídeos recibes un certificado de formación completada de 24 h 09 min, que puedes presentar ${n.a} ` +
      `como formación complementaria. Tus datos de pago no se comparten.`
    );
  }
  return (
    `Puedes solicitar ${n.a} que tenga en cuenta las horas del curso como formación complementaria; su ` +
    `reconocimiento depende siempre ${n.de}. Para ello, ${n.el} podrá recibir un resumen de tu avance en el curso ` +
    `(lecciones vistas y horas de visionado). Al completar el curso recibes un certificado de formación completada de 24 h 09 min ` +
    `(23 h 24 min de vídeo y una clase individual de 45 min con Jorge). Tus datos de pago no se comparten.`
  );
}

// Mensaje de la pantalla de pago de Stripe (texto plano, sin asterisco; admite hasta 1.200 caracteres).
export function avisoEntidad(entidad: Entidad): string {
  return `${avisoCorto(entidad)}. ${notaHoras(entidad)}`;
}
