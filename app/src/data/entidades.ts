// Entidades colaboradoras del programa institucional.
// Cada entrada genera su landing en /colaboraciones/[slug].
// Maqueta: de momento solo hay una entidad de ejemplo, sin pago real.
export type Entidad = {
  slug: string;
  nombre: string;
  // Nombre abreviado para titulares y etiquetas (por ejemplo, las siglas). Sin él se usa el nombre completo.
  nombreCorto?: string;
  // Ruta pública del logo (por ejemplo /colaboraciones/mi-federacion.png). Sin logo, la página muestra un hueco.
  logo?: string;
  // Logo en blanco o transparente: se muestra sobre el fondo oscuro de la página, sin la caja blanca.
  logoSinFondo?: boolean;
  // Tipo de entidad: "Federación", "Asociación de entrenadores", "Club"...
  tipo?: string;
  // Segunda línea del titular de la página (tras «Condiciones especiales»). Sin ella: «para los miembros de <nombre corto>.»
  titular?: string;
  // Añade un asterisco al titular que lleva a la nota sobre horas complementarias.
  titularAsterisco?: boolean;
  // Reconocimientos propios de esta colaboración, que se suman al palmarés de la sección «Hola, soy Jorge Lorenzo».
  palmaresExtra?: { icon: string; title: string; sub: string }[];
  // Fotos propias de esta colaboración, que van antes de la foto con Scariolo en el carrusel de «Hola, soy Jorge Lorenzo».
  fotosExtra?: { src: string; alt: string; pie: string; pos?: string }[];
  // Una línea sobre la entidad para el bloque de colaboración. Sin ella se usa la descripción.
  dato?: string;
  // Muestra el nombre de la entidad junto al logo en la cabecera (para logos que son una foto y no dicen quién es).
  nombreJuntoAlLogo?: boolean;
  // Nombre propio sin artículo («de Basket De Elite», no «de la Basket De Elite»). Para creadores y canales.
  sinArticulo?: boolean;
  // Nota de horas centrada en el certificado: para entidades que ya han dicho que aceptan el certificado como formación complementaria.
  notaCertificado?: boolean;
  // Sin nota de horas complementarias ni asterisco: para colaboraciones sin reconocimiento de formación (no son federaciones).
  sinNotaHoras?: boolean;
  // Presentación breve de la entidad (2-3 líneas). Sin texto, la página muestra uno de ejemplo.
  descripcion?: string;
  // Código promocional de Stripe de la entidad (50 € de descuento). Sin código, el botón de pago queda desactivado.
  codigo?: string;
  // Web oficial de la entidad.
  web?: string;
  // Vídeo personalizado de Jorge para esta entidad (id de Bunny, de la misma biblioteca que las lecciones de muestra).
  // Aparece el primero en la página, antes de las lecciones de muestra.
  videoPersonal?: { id: string; titulo: string };
  // Mensaje de la entidad a sus miembros (opcional).
  mensaje?: { texto: string; firma: string };
};

export const entidades: Entidad[] = [
  {
    slug: "aeeb",
    nombre: "Asociación Española de Entrenadores de Baloncesto",
    nombreCorto: "AEEB",
    logo: "/colaboraciones/aeeb.png",
    codigo: "AEEB",
    tipo: "Asociación",
    sinNotaHoras: true,
    titular: "para los miembros de la AEEB.",
    dato: "La asociación de entrenadores de baloncesto de ámbito nacional.",
    descripcion: "La Asociación Española de Entrenadores de Baloncesto reúne a los profesionales y técnicos del baloncesto. Los miembros de la AEEB pueden acceder al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://www.aeeb.es/",
  },
  {
    slug: "aaeeb",
    nombre: "Asociación Aragonesa de Entrenadoras y Entrenadores de Baloncesto",
    nombreCorto: "AAEEB",
    logo: "/colaboraciones/aaeeb.webp",
    codigo: "AAEEB",
    tipo: "Asociación",
    sinNotaHoras: true,
    videoPersonal: { id: "25f3619a-2d65-436a-b6ec-9e75acdcae32", titulo: "Mensaje de Jorge Lorenzo para la AAEEB" },
    dato: "Reúne a las entrenadoras y entrenadores de baloncesto de Aragón.",
    descripcion: "La AAEEB reúne a las entrenadoras y entrenadores de baloncesto de Aragón. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://aaeeb.es/",
  },
  {
    slug: "aceeb",
    nombre: "Associació Catalana d'Entrenadors i Entrenadores de Basquetbol",
    nombreCorto: "ACEEB",
    logo: "/colaboraciones/aceeb.png",
    codigo: "ACEEB",
    tipo: "Asociación",
    sinNotaHoras: true,
    titular: "para los Entrenadores Catalanes.",
    dato: "Reúne a las entrenadoras y entrenadores de baloncesto de Cataluña.",
    descripcion: "La ACEEB reúne a las entrenadoras y entrenadores de baloncesto de Cataluña. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://aceeb.cat/",
  },
  {
    slug: "fbpa",
    nombre: "Federación de Baloncesto del Principado de Asturias",
    nombreCorto: "FBPA",
    logo: "/colaboraciones/fbpa.png",
    codigo: "FBPA",
    notaCertificado: true,
    tipo: "Federación",
    titular: "para los Entrenadores Asturianos.",
    palmaresExtra: [{ icon: "🏆", title: "Entrenador del Año FBPA", sub: "2017" }],
    fotosExtra: [{ src: "/fotos/jorge-premio-fbpa-2017.webp", alt: "Jorge Lorenzo recibiendo el premio de Entrenador del Año de la FBPA en 2017", pie: "Premio Entrenador del Año · FBPA 2017 🏆", pos: "45% 50%" }],
    dato: "La federación que representa al baloncesto en Asturias.",
    descripcion: "La FBPA es la federación que representa al baloncesto en el Principado de Asturias. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://www.fbpa.es/",
  },
  {
    slug: "fcbaloncesto",
    nombre: "Federación Canaria de Baloncesto",
    nombreCorto: "Federación Canaria",
    logo: "/colaboraciones/fcbaloncesto.png",
    codigo: "FCBALONCESTO",
    tipo: "Federación",
    titular: "para los Entrenadores Canarios.",
    dato: "La federación canaria, con su propio Club del Entrenador.",
    descripcion: "La Federación Canaria de Baloncesto representa al baloncesto en Canarias y cuenta con un Club del Entrenador para sus técnicos. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://fcbaloncesto.es/",
  },
  {
    slug: "fbmadrid",
    nombre: "Federación de Baloncesto de Madrid",
    nombreCorto: "FBM",
    logo: "/colaboraciones/fbm.png",
    logoSinFondo: true,
    codigo: "FBMADRID",
    tipo: "Federación",
    titular: "para los Entrenadores Madrileños.",
    dato: "La federación madrileña, con su propia Escuela de Entrenadores.",
    descripcion: "La FBM es la federación que representa al baloncesto en la Comunidad de Madrid y cuenta con su propia Escuela de Entrenadores. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://www.fbm.es/",
  },
  {
    slug: "frb",
    nombre: "Federación Riojana de Baloncesto",
    nombreCorto: "FRB",
    logo: "/colaboraciones/frb.png",
    logoSinFondo: true,
    codigo: "FRIOJAB",
    tipo: "Federación",
    titular: "para los Entrenadores Riojanos.",
    dato: "La federación que representa al baloncesto en La Rioja.",
    descripcion: "La FRB es la federación que representa al baloncesto en La Rioja. Con esta colaboración, sus miembros acceden al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://frbaloncesto.com/",
  },
  {
    slug: "basketdeelite",
    nombre: "Basket De Elite",
    logo: "/colaboraciones/basketdeelite.png",
    logoSinFondo: true,
    nombreJuntoAlLogo: true,
    codigo: "BASKETDEELITE",
    tipo: "Comunidad",
    sinArticulo: true,
    sinNotaHoras: true,
    titular: "para la comunidad de Basket De Elite.",
    dato: "El canal de Iñigo Santamaría, coach: ayuda a entender el baloncesto como un entrenador.",
    descripcion: "Basket De Elite es el canal de Iñigo Santamaría, coach: ayuda a entender el baloncesto como un entrenador, con análisis de Euroliga, NBA, ACB y selección española en YouTube e Instagram. Con esta colaboración, su comunidad accede al Laboratorio del Entrenador en condiciones especiales.",
    web: "https://www.youtube.com/@BasketDeElite",
  },
  {
    slug: "ejemplo",
    nombre: "Federación de Ejemplo",
    tipo: "Federación",
    descripcion: "Aquí irá la presentación de la entidad: quiénes son, a cuántos entrenadores representan y por qué han decidido ofrecer esta formación a sus miembros.",
    web: "https://www.ejemplo.es",
    mensaje: { texto: "Mensaje de la entidad a sus entrenadores sobre por qué recomiendan esta formación.", firma: "Nombre y cargo, Federación de Ejemplo" },
  },
];

// Fin de la colaboración de esta temporada.
export const COLABORACION_HASTA = "31 de agosto de 2027";
export const PRECIO_PUBLICO = "249,99€";
export const PRECIO_ENTIDAD = "199,99€";
