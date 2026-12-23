// Registra en Basketouch Hub que una persona ha comprado un curso completo, con la campaña, el medio y el
// contenido (botón o mail) de los que venía. Así el Hub sabe quién compró desde qué mail o anuncio, y
// reconoce a los clientes para excluirlos de futuras promociones.
// Es un evento de ciclo de vida: no cambia el consentimiento de email que la persona ya tuviera.
// Nunca debe romper el cobro: quien lo llama captura el error.

export type ClientEvent = {
  email: string;
  firstName: string;
  lastName?: string;
  stripeSessionId: string;
  productSlug: string | null;
  amountMinor: number | null;
  currency: string | null;
  attribution: Record<string, string | undefined>;
  confirmedCourse?: { title: string; livemode: boolean };
};

async function postClient(input: ClientEvent): Promise<Response | null> {
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!endpoint || !secret) return null;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach",
        event_type: "lifecycle_updated",
        // Un reintento del webhook de Stripe no duplica el evento.
        event_id: `stripe:${input.stripeSessionId}:client`,
        email: input.email,
        first_name: input.firstName || null,
        last_name: input.lastName || null,
        source: "laboratorio_compra",
        lifecycle: "client",
        payload: {
          stripe_session_id: input.stripeSessionId,
          product: input.productSlug,
          amount_minor: input.amountMinor,
          currency: input.currency?.toUpperCase() ?? null,
          ...(input.confirmedCourse ? { purchase_kind: "course", payment_status: "paid", livemode: input.confirmedCourse.livemode, course_title: input.confirmedCourse.title } : {}),
          utm_source: input.attribution.utm_source ?? null,
          utm_medium: input.attribution.utm_medium ?? null,
          utm_campaign: input.attribution.utm_campaign ?? null,
          utm_content: input.attribution.utm_content ?? null,
        },
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) console.error("Hub no registró al cliente:", response.status);
    return response;
  } catch {
    console.error("Error registrando al cliente en el Hub");
    return null;
  }
}

export async function reportClientToHub(input: ClientEvent): Promise<"saved" | "unconfigured" | "failed"> {
  if (!process.env.HUB_CONTACT_EVENTS_URL || !process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET) return "unconfigured";
  return (await postClient(input))?.ok ? "saved" : "failed";
}

// Aceptar solo el acuse explícito del Hub nuevo, nunca un 200 ambiguo.
export async function reportCourseToHub(input: ClientEvent): Promise<"queued" | "disabled" | "failed"> {
  const response = await postClient(input);
  if (!response?.ok) return "failed";
  const data = await response.json().catch(() => null);
  if (data?.course_welcome_status === "queued" && data.course_welcome_queued === true) return "queued";
  if (data?.course_welcome_status === "disabled" && data.course_welcome_queued === false) return "disabled";
  return "failed";
}
