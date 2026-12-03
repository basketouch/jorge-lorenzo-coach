import { boton, correoCoach, esc, parrafo } from "@/lib/email-shell";
import { formatMadrid } from "@/lib/mentoria";
import { sendEmail } from "@/lib/send-email";

type ReservationEmail = {
  id: string;
  nombre: string;
  email: string;
  fecha_inicio: string;
  fecha_fin: string;
  serviceTitle: string;
};

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.jorgelorenzo.coach";
const JORGE_EMAIL = process.env.JORGE_EMAIL ?? "info@jorgelorenzo.coach";

function sessionDetails(reservation: ReservationEmail) {
  const date = formatMadrid(reservation.fecha_inicio, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const start = formatMadrid(reservation.fecha_inicio, { hour: "2-digit", minute: "2-digit" });
  const end = formatMadrid(reservation.fecha_fin, { hour: "2-digit", minute: "2-digit" });
  return { date, start, end };
}

function calendarLink(reservation: ReservationEmail) {
  const compact = (value: string) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${reservation.serviceTitle} · Jorge Lorenzo`,
    dates: `${compact(reservation.fecha_inicio)}/${compact(reservation.fecha_fin)}`,
    ctz: "Europe/Madrid",
    details: "Sesión reservada con Jorge Lorenzo. Recibirás el acceso a la videollamada antes de la sesión.",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function detailsHtml(reservation: ReservationEmail) {
  const { date, start, end } = sessionDetails(reservation);
  return parrafo(`<strong>${esc(reservation.serviceTitle)}</strong><br>${esc(date)} · ${esc(start)}–${esc(end)} h (hora de Madrid)`);
}

export async function sendMentoringConfirmation(reservation: ReservationEmail, options?: { resend?: boolean }) {
  const { date, start } = sessionDetails(reservation);
  return sendEmail({
    to: reservation.email,
    toName: reservation.nombre,
    subject: `Reserva confirmada · ${date} a las ${start}`,
    tipo: "mentoria_confirmacion",
    idempotencyKey: `mentoria-confirmacion-${reservation.id}${options?.resend ? `-${Date.now()}` : ""}`,
    html: correoCoach({
      title: "Tu sesión está confirmada",
      motivo: "Recibes este correo porque has reservado una sesión con Jorge Lorenzo.",
      bodyHtml: parrafo(`Hola ${esc(reservation.nombre)},`) +
        parrafo("Tu reserva ha quedado confirmada. Guarda este correo: te ayudará a tener todos los datos a mano.") +
        detailsHtml(reservation) +
        boton(calendarLink(reservation), "Añadir al calendario") +
        parrafo(`Si necesitas cambiarla, responde a este correo o escribe a <a href="mailto:${JORGE_EMAIL}">${JORGE_EMAIL}</a>.`),
    }),
  });
}

export async function sendMentoringRescheduled(reservation: ReservationEmail) {
  return sendEmail({
    to: reservation.email,
    toName: reservation.nombre,
    subject: "Tu sesión ha cambiado de horario",
    tipo: "mentoria_reprogramada",
    idempotencyKey: `mentoria-reprogramada-${reservation.id}-${reservation.fecha_inicio}`,
    html: correoCoach({
      title: "Tu sesión se ha reprogramado",
      motivo: "Recibes este correo porque Jorge Lorenzo ha actualizado tu reserva.",
      bodyHtml: parrafo(`Hola ${esc(reservation.nombre)},`) +
        parrafo("Hemos actualizado el día y la hora de tu sesión.") + detailsHtml(reservation) +
        boton(calendarLink(reservation), "Actualizar mi calendario"),
    }),
  });
}

export async function sendMentoringCancellation(reservation: ReservationEmail) {
  return sendEmail({
    to: reservation.email,
    toName: reservation.nombre,
    subject: "Tu sesión ha sido cancelada",
    tipo: "mentoria_cancelada",
    idempotencyKey: `mentoria-cancelada-${reservation.id}`,
    html: correoCoach({
      title: "Tu sesión se ha cancelado",
      motivo: "Recibes este correo porque Jorge Lorenzo ha cancelado tu reserva.",
      bodyHtml: parrafo(`Hola ${esc(reservation.nombre)},`) + parrafo("La sesión ya no está en la agenda. Si quieres buscar otro momento, responde a este correo y lo coordinamos contigo.") + detailsHtml(reservation),
    }),
  });
}

export async function sendMentoringReminder(reservation: ReservationEmail, hours: 24 | 1) {
  const { date, start } = sessionDetails(reservation);
  return sendEmail({
    to: reservation.email,
    toName: reservation.nombre,
    subject: hours === 24 ? `Recordatorio: tu sesión es mañana a las ${start}` : `Recordatorio: tu sesión empieza a las ${start}`,
    tipo: "mentoria_recordatorio",
    idempotencyKey: `mentoria-recordatorio-${hours}h-${reservation.id}`,
    html: correoCoach({
      title: hours === 24 ? "Tu sesión es mañana" : "Tu sesión empieza en una hora",
      motivo: "Recibes este recordatorio porque tienes una sesión reservada con Jorge Lorenzo.",
      bodyHtml: parrafo(`Hola ${esc(reservation.nombre)},`) +
        parrafo(hours === 24 ? "Te recuerdo que mañana tienes una sesión reservada." : "Te recuerdo que tu sesión comienza dentro de una hora.") +
        detailsHtml(reservation) + boton(calendarLink(reservation), "Ver en mi calendario") +
        parrafo(`¿Necesitas ayuda? Responde a este correo o escribe a <a href="mailto:${JORGE_EMAIL}">${JORGE_EMAIL}</a>.`),
    }),
  });
}

export async function sendMentoringInternalNotice(reservation: ReservationEmail, kind: "confirmed" | "rescheduled" | "cancelled") {
  const labels = { confirmed: "Nueva reserva", rescheduled: "Reserva reprogramada", cancelled: "Reserva cancelada" };
  return sendEmail({
    to: JORGE_EMAIL,
    toName: "Jorge Lorenzo",
    subject: `${labels[kind]} · ${reservation.nombre}`,
    tipo: "aviso_interno",
    idempotencyKey: `mentoria-interno-${kind}-${reservation.id}-${reservation.fecha_inicio}`,
    html: correoCoach({
      title: labels[kind],
      motivo: "Aviso interno de reservas de mentoría.",
      bodyHtml: parrafo(`<strong>${esc(reservation.nombre)}</strong> · ${esc(reservation.email)}`) + detailsHtml(reservation) + boton(`${SITE_URL}/admin/mentorias`, "Abrir reservas"),
    }),
  });
}
