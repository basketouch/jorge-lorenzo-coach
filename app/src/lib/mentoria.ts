export const MENTORING_TIME_ZONE = "Europe/Madrid";

export type MentoringService = {
  id: string;
  slug: string;
  titulo: string;
  descripcion: string | null;
  duracion_minutos: number;
  descanso_minutos: number;
  acceso: "publico" | "alumnos";
  curso_id: number | null;
  precio_cents: number | null;
  stripe_price_id: string | null;
  imagen_url: string | null;
  imagen_alt: string | null;
  temas_titulo: string | null;
  temas: string[];
  temas_cierre: string | null;
  orden: number;
  activo: boolean;
};

export type AvailabilityWindow = {
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  activo: boolean;
};

type MadridParts = { year: number; month: number; day: number; hour: number; minute: number };

const madridFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: MENTORING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function madridParts(date: Date): MadridParts {
  const values = Object.fromEntries(
    madridFormatter.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return {
    year: Number(values.year), month: Number(values.month), day: Number(values.day),
    hour: Number(values.hour), minute: Number(values.minute),
  };
}

export function madridDateKey(date = new Date()) {
  const parts = madridParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

/** Convierte una fecha/hora que se ve en Madrid a un instante UTC, también en cambios de hora. */
export function madridDateTimeToUtc(dateKey: string, time: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const [hour, minute] = time.slice(0, 5).split(":").map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wanted;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const seen = madridParts(new Date(guess));
    const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
    guess += wanted - seenAsUtc;
  }
  return new Date(guess);
}

export function madridWeekday(dateKey: string) {
  // A mediodía UTC siempre pertenece al mismo día civil en Madrid.
  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function addMinutes(time: string, minutes: number) {
  const [hour, minute] = time.slice(0, 5).split(":").map(Number);
  const total = hour * 60 + minute + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function minutesBetween(start: string, end: string) {
  const [startHour, startMinute] = start.slice(0, 5).split(":").map(Number);
  const [endHour, endMinute] = end.slice(0, 5).split(":").map(Number);
  return endHour * 60 + endMinute - startHour * 60 - startMinute;
}

export function formatMadrid(date: string | Date, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-ES", { timeZone: MENTORING_TIME_ZONE, ...options }).format(new Date(date));
}
