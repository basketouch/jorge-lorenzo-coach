export const landingLabels = {
  kicker: "Curso de baloncesto",
  edicion: "",
  programa: "Qué vamos a trabajar",
  avisoTitulo: "",
  avisoTexto: "",
  masInfo: "Más información",
  temarioIntro: "¿Quieres más detalle?",
  temarioLink: "Ver el temario detallado",
  instructorEtiqueta: "Con Jorge Lorenzo",
  instructorTitulo: "Experiencia de élite, aplicable a tu equipo.",
  instructorFoto: "/fotos/Mundial Oro 19.jpg",
  instructorAlt: "Jorge Lorenzo con el trofeo del Mundial 2019",
  instructorBio: "Entrenador asistente de la Selección Española absoluta durante ambas conquistas.",
  paraQuien: "¿Para quién es?",
  muestraTitulo: "Muestra del contenido",
  muestraTexto: "Descubre el nivel y el formato antes de decidir.",
  temario: "Temario completo",
  inscripcion: "Acceso al curso",
  ofertaEtiqueta: "",
  ofertaDetalle: "",
  precioReferencia: "precio habitual",
  btnInscripcion: "Ver inscripción",
  btnPrograma: "Ver programa",
  btnComprar: "Comprar",
  btnContinuar: "Continuar curso",
  btnGratis: "Acceder al curso",
  btnSkool: "Entrar a la comunidad",
  skoolEtiqueta: "Opción comunidad",
  skoolDetalle: "Acceso completo · Solo para miembros de la comunidad Skool",
  pagoDetalle: "Acceso directo · Pago único",
  proximamente: "Próximamente",
  aperturaDetalle: "Nueva apertura",
  cerradoDetalle: "Este curso no está disponible en este momento. Vuelve pronto.",
  faqTitulo: "Preguntas frecuentes",
  faqSubtitulo: "",
  contactoTitulo: "¿Tienes alguna otra duda?",
  contactoTexto: "Escríbenos directamente y te respondemos.",
  contactoBoton: "Contactar",
  promosTitulo: "Ventajas para alumnos",
  promosTexto: "Herramientas opcionales. Puedes seguir el curso con el programa que prefieras.",
};

export type LandingLabels = typeof landingLabels;
export type LandingCard = { titulo: string; descripcion: string; etiqueta: string; icono: string };
export type LandingFaq = { q: string; a: string };
export type LandingPromo = { nombre: string; oferta: string; detalle: string };
export type LandingConfig = {
  labels: LandingLabels;
  resumen: string;
  datos: string[] | null;
  tarjetas: LandingCard[] | null;
  mostrarInstructor: boolean;
  logros: string[];
  incluye: string[] | null;
  preguntas: LandingFaq[];
  promociones: LandingPromo[];
};
type CursoLanding = { slug: string; descripcion?: string | null; descripcion_larga?: string | null; lo_que_trabajamos?: { icono: string; texto: string }[] | null; landing_config?: unknown };

export const MAX_COURSE_EDITION_LENGTH = 60;
function validEdition(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_COURSE_EDITION_LENGTH && !/[\u0000-\u001f\u007f]/.test(value);
}
export function readCourseEdition(config: unknown): string {
  if (!config || typeof config !== "object" || Array.isArray(config)) return "";
  const labels = (config as Record<string, unknown>).labels;
  if (!labels || typeof labels !== "object" || Array.isArray(labels)) return "";
  const edition = (labels as Record<string, unknown>).edicion;
  return validEdition(edition) ? edition.trim() : "";
}

export function resolveLanding(curso: CursoLanding): LandingConfig {
  const scouting = curso.slug === "scouting-del-analisis-al-plan-de-partido";
  const lab = curso.slug === "laboratorio-2526";
  const base: LandingConfig = {
    labels: { ...landingLabels },
    resumen: "",
    datos: null,
    tarjetas: null,
    mostrarInstructor: true,
    logros: ["Campeón del Mundo · 2019", "Campeón de Europa · 2022"],
    incluye: null,
    preguntas: lab ? [
      { q: "¿Necesito ser miembro de Skool?", a: "No. Puedes comprar el curso y acceder en esta web sin suscripción." },
      { q: "¿El acceso es permanente?", a: "Sí. Si lo compras en la web, puedes ver el contenido las veces que quieras, sin suscripción." },
      { q: "¿Qué incluye?", a: "El archivo completo del Laboratorio 25/26: 23 h 24 min de vídeo y una clase individual con Jorge de 45 minutos." },
      { q: "¿Hay certificado?", a: "Sí. Al completar los vídeos puedes descargar un certificado de 24 h 09 min desde tu panel." },
      { q: "¿Qué diferencia hay con Skool?", a: "La compra web es de pago único y el acceso de la comunidad está ligado a la membresía." },
    ] : [
      { q: "¿Dónde accedo al curso?", a: "Desde tu cuenta en jorgelorenzo.coach." },
      { q: "¿Qué contiene?", a: "Consulta el temario y lo que incluye este curso en esta página." },
    ],
    promociones: [],
  };
  if (lab) Object.assign(base.labels, { avisoTitulo: "Clase individual conmigo, incluida en el curso", avisoTexto: "Al terminar, reserva una videollamada de 45 minutos conmigo: repasamos lo que más te ha servido y cómo aplicarlo con tu equipo. Sin coste. El curso suma 24 h 09 min y certificado de formación completada." });
  if (scouting) {
    Object.assign(base.labels, {
      kicker: "Formación práctica · Nivel 1", programa: "Tres sesiones. Un proceso completo.",
      temario: "Detalle de las sesiones", inscripcion: "Tu plaza en el curso",
      ofertaEtiqueta: "PREVENTA · PRIMERAS 10 PLAZAS", ofertaDetalle: "Preventa: 10 plazas · Después, 20 plazas a 120€",
      precioReferencia: "precio ordinario", btnComprar: "Reservar mi plaza",
      faqSubtitulo: "Lo que más nos preguntan.",
      promosTitulo: "Herramientas opcionales",
    });
    base.resumen = "Prepárate para competir mejor. Aprende a transformar el análisis del rival en decisiones útiles para tu equipo.";
    base.datos = ["3 sesiones online en directo", "6 h 45 min", "30 plazas máximo"];
    base.tarjetas = [
      { titulo: "Qué analizar", descripcion: "Identifica lo que realmente importa del rival: ataque, defensa y jugadores.", etiqueta: "SESIÓN 1 · 2 H", icono: "buscar" },
      { titulo: "Cómo analizar", descripcion: "Organiza el vídeo, etiqueta acciones y detecta patrones con partidos reales.", etiqueta: "SESIÓN 2 · 2 H", icono: "video" },
      { titulo: "Cómo aplicarlo", descripcion: "Convierte tus conclusiones en decisiones, comunicación y un plan de partido.", etiqueta: "SESIÓN 3 · 2 H", icono: "pista" },
    ];
    base.incluye = ["3 clases online de 2 horas", "Clase individual de 45 min con Jorge a elegir en su agenda", "Certificado de 6 h 45 min", "Grabaciones con acceso permanente", "Documentación de trabajo", "Partidos reales de la Liga U22", "Sin software obligatorio"];
    base.preguntas = [
      { q: "¿Necesito CutSports?", a: "No. Lo utilizaremos para las demostraciones, pero la metodología es aplicable con cualquier herramienta de análisis de vídeo." },
      { q: "¿Y si no puedo asistir en directo?", a: "Tendrás acceso permanente a las grabaciones desde tu cuenta en esta web." },
      { q: "¿Qué material recibiré?", a: "Además de las tres sesiones, documentación de trabajo para aplicar la metodología a otros rivales." },
      { q: "¿A quién va dirigido?", a: "A entrenadores principales, ayudantes y analistas de cualquier categoría que quieran mejorar su preparación de partidos." },
    ];
    base.promociones = [
      {"nombre":"CutSports","oferta":"15 % en el plan individual anual","detalle":"169,15 € en lugar de 199 €. Solicítalo desde el aula cuando quieras, incluso después del curso. Si ya tienes el plan, solicítalo antes de tu próxima renovación. Las nuevas altas sin prueba previa disponen de 30 días gratis."},
      {"nombre":"DrawSports","oferta":"Pizarra táctica para iPad","detalle":"La utilizaremos para presentar vídeos y diseñar tareas de entrenamiento. Puedes seguir el curso con la herramienta que prefieras."},
    ];
  }
  if (curso.landing_config && typeof curso.landing_config === "object" && !Array.isArray(curso.landing_config)) {
    const saved = curso.landing_config as Partial<LandingConfig>;
    return { ...base, ...saved, labels: { ...base.labels, ...saved.labels, edicion: readCourseEdition(saved) } };
  }
  return base;
}

export function validLanding(value: unknown): value is LandingConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (JSON.stringify(value).length > 150000) return false;
  const str = (x: unknown, max = 2500): x is string => typeof x === "string" && x.length <= max;
  const list = (x: unknown): boolean => Array.isArray(x) && x.length <= 30 && x.every(y => str(y, 500));
  const rows = (x: unknown, keys: string[]) => Array.isArray(x) && x.length <= 30 && x.every(row => row && typeof row === "object" && !Array.isArray(row) && keys.every(k => str(row[k])));
  if (!v.labels || typeof v.labels !== "object" || Array.isArray(v.labels)) return false;
  const labels = v.labels as Record<string, unknown>;
  if (!Object.keys(landingLabels).every(k => k === "edicion" || str(labels[k]))) return false;
  if (labels.edicion !== undefined && !validEdition(labels.edicion)) return false;
  const imagen = labels.instructorFoto;
  if (typeof imagen !== "string" || (imagen && !(/^\/(?!\/)/.test(imagen) || /^https:\/\/[^\s]+$/.test(imagen)))) return false;
  return str(v.resumen) && (v.datos === null || list(v.datos)) && (v.tarjetas === null || rows(v.tarjetas, ["titulo","descripcion","etiqueta","icono"])) &&
    typeof v.mostrarInstructor === "boolean" && list(v.logros) && (v.incluye === null || list(v.incluye)) &&
    rows(v.preguntas, ["q","a"]) && rows(v.promociones, ["nombre","oferta","detalle"]);
}
