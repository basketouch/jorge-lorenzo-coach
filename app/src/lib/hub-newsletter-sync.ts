const HUB_NEWSLETTER_LIST = "newsletter-jorge-lorenzo";

/**
 * Refleja en el CRM de Basketouch Hub un cambio de consentimiento de la newsletter hecho en la web
 * (baja o reconfirmación). La base de la newsletter sigue siendo la fuente de los envíos: esto solo
 * mantiene al día el contacto y su pertenencia a la lista. Nunca lanza error ni bloquea a quien
 * acaba de actuar; devuelve null si salió bien o el motivo del fallo.
 */
export async function syncNewsletterConsentToHub(input: {
  email: string;
  consent: boolean;
  source: string;
  textVersion?: string;
  firstName?: string | null;
}): Promise<string | null> {
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!endpoint || !secret) return "sin conexión configurada con el Hub";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach",
        event_type: "consent_updated",
        event_id: crypto.randomUUID(),
        email: input.email,
        ...(input.firstName ? { first_name: input.firstName } : {}),
        source: input.source,
        lifecycle: "lead",
        email_marketing_consent: input.consent,
        ...(input.textVersion ? { consent_text_version: input.textVersion } : {}),
        payload: { contact_list: HUB_NEWSLETTER_LIST, asset: "newsletter" },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok ? null : `${response.status} ${(await response.text()).slice(0, 300)}`;
  } catch (error) {
    return error instanceof Error ? error.message : "error de red con el Hub";
  }
}
