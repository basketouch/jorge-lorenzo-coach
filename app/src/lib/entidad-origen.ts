import { entidades, type Entidad } from "@/data/entidades";

export function buscarEntidad(slug: unknown): Entidad | undefined {
  return typeof slug === "string" ? entidades.find((e) => e.slug === slug) : undefined;
}

// Aviso que se muestra a quien compra con las condiciones de una entidad, en la página de la entidad y en la
// pantalla de pago de Stripe. Borrador: conviene que lo revise quien lleve la protección de datos antes de
// ofrecérselo a una entidad real. Stripe admite hasta 1.200 caracteres en este mensaje.
export function avisoEntidad(entidad: Entidad): string {
  const nombre = entidad.nombreCorto ?? entidad.nombre;
  return (
    `Compras con las condiciones de ${nombre}. Si ${nombre} lo solicita, le facilitaremos información sobre tu ` +
    `actividad en el curso (lecciones vistas, tiempo de visionado y fechas) para su control de formación. ` +
    `No se comparten tus datos de pago.`
  );
}
