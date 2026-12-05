// Consentimiento de email de marketing de los formularios de captación de la web (registro de cuenta,
// lección de prueba y lista de espera). La casilla va SIN marcar y solo quien la marca entra en el Hub
// como contacto con consentimiento. Si se cambia el texto de la casilla, hay que cambiar también la versión.

export const MARKETING_CONSENT_VERSION = "jlc-marketing-web-v1";
export const MARKETING_CONSENT_TEXT =
  "Quiero recibir novedades de Jorge Lorenzo por email. Puedo darme de baja cuando quiera.";

/** Consentimiento específico mostrado al reservar una mentoría. */
export const INSIDE_LIFE_CONSENT_VERSION = "inside-life-mentoria-v1";
export const INSIDE_LIFE_CONSENT_TEXT =
  "Quiero recibir Inside Life por email: ideas sobre baloncesto, liderazgo e innovación. Puedo darme de baja cuando quiera.";

export type OrigenCaptacion = "registro" | "leccion" | "espera" | "sala" | "mentoria";

/** Origen guardado en el Hub, para saber de qué formulario viene cada contacto. */
export const ORIGEN_HUB: Record<OrigenCaptacion, string> = {
  registro: "jorgelorenzo.coach/registro",
  leccion: "jorgelorenzo.coach/leccion-prueba",
  espera: "jorgelorenzo.coach/lista-espera",
  sala: "jorgelorenzo.coach/sala-enlace",
  mentoria: "jorgelorenzo.coach/mentoria",
};
