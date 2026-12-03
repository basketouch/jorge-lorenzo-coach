type ReservationEmail = {
  id: string;
  nombre: string;
  email: string;
  fecha_inicio: string;
  fecha_fin: string;
  serviceTitle: string;
  serviceSlug?: string | null;
};

type MentoringEvent = "confirmed" | "rescheduled" | "cancelled" | "resend_confirmation";

const endpoint = () => {
  if (process.env.HUB_MENTORING_RESERVATIONS_URL) return process.env.HUB_MENTORING_RESERVATIONS_URL;
  const contactEvents = process.env.HUB_CONTACT_EVENTS_URL;
  return contactEvents?.replace(/\/api\/contacts\/events\/?$/, "/api/mentoring/reservations") ?? null;
};

async function notifyHub(reservation: ReservationEmail, event: MentoringEvent, options?: { consent?: boolean; lifecycle?: "lead" | "client" }) {
  const url = endpoint();
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  if (!url || !secret) throw new Error("Falta configurar el acceso de mentorías al Hub.");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify({
      event,
      reservation_id: reservation.id,
      email: reservation.email,
      name: reservation.nombre,
      service_title: reservation.serviceTitle,
      service_slug: reservation.serviceSlug ?? null,
      starts_at: reservation.fecha_inicio,
      ends_at: reservation.fecha_fin,
      ...(options?.consent ? { marketing_consent: true } : {}),
      ...(options?.lifecycle ? { lifecycle: options.lifecycle } : {}),
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `El Hub no ha aceptado el aviso (${response.status}).`);
  }
}

/** El Hub crea el lead, guarda la reserva y encola confirmación y recordatorios. */
export function sendMentoringConfirmation(reservation: ReservationEmail, options?: { resend?: boolean; consent?: boolean; lifecycle?: "lead" | "client" }) {
  return notifyHub(reservation, options?.resend ? "resend_confirmation" : "confirmed", options);
}

export function sendMentoringRescheduled(reservation: ReservationEmail) {
  return notifyHub(reservation, "rescheduled");
}

export function sendMentoringCancellation(reservation: ReservationEmail) {
  return notifyHub(reservation, "cancelled");
}
