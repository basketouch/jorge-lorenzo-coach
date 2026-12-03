import { entidades, type Entidad } from "@/data/entidades";

export function buscarEntidad(slug: unknown): Entidad | undefined {
  return typeof slug === "string" ? entidades.find((e) => e.slug === slug) : undefined;
}

// Aviso que se muestra a quien compra con las condiciones de una entidad, en la página de la entidad y en la
// pantalla de pago de Stripe. Borrador: conviene que lo revise quien lleve la protección de datos antes de
// ofrecérselo a una entidad real. Stripe admite hasta 1.200 caracteres en este mensaje.
export function avisoEntidad(entidad: Entidad): string {
  const nombre = entidad.nombreCorto ?? entidad.nombre;
  // Artículo según el tipo: «la» para federaciones y asociaciones, «el» para clubes.
  const articulo = /club|equipo/i.test(entidad.tipo ?? "") ? "el" : "la";
  return (
    `Compras con las condiciones especiales de ${articulo} ${nombre}. Si ${articulo} ${nombre} lo solicita para el ` +
    `seguimiento de la formación de sus miembros, podrá recibir un resumen de tu avance en el curso (lecciones vistas ` +
    `y horas de visionado). Tus datos de pago no se comparten con nadie.`
  );
}
