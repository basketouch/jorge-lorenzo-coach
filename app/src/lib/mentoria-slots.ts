import {
  addDays,
  addMinutes,
  AvailabilityWindow,
  madridDateKey,
  madridDateTimeToUtc,
  madridWeekday,
  MentoringService,
  minutesBetween,
} from "@/lib/mentoria";

export type MentoringSlot = { start: string; end: string; date: string };

type Period = { inicio: string; fin: string };

export const MENTORING_BOOKING_HORIZON_DAYS = 366;

const overlaps = (start: Date, end: Date, period: Period) => start < new Date(period.fin) && end > new Date(period.inicio);

/** Huecos en incrementos de 15 min. Solo se generan en el servidor para evitar reservas manipuladas. */
export function calculateMentoringSlots(input: {
  service: MentoringService;
  availability: AvailabilityWindow[];
  reserved: Period[];
  blocked: Period[];
  from?: string;
  days?: number;
}) {
  const from = input.from && /^\d{4}-\d{2}-\d{2}$/.test(input.from) ? input.from : madridDateKey();
  const slots: MentoringSlot[] = [];
  const periods = [...input.reserved, ...input.blocked];

  for (let offset = 0; offset < (input.days ?? MENTORING_BOOKING_HORIZON_DAYS); offset += 1) {
    const date = addDays(from, offset);
    const windows = input.availability.filter((window) => window.activo && window.dia_semana === madridWeekday(date));
    for (const window of windows) {
      const total = minutesBetween(window.hora_inicio, window.hora_fin);
      for (let minute = 0; minute + input.service.duracion_minutos <= total; minute += 15) {
        const start = madridDateTimeToUtc(date, addMinutes(window.hora_inicio, minute));
        const end = new Date(start.getTime() + input.service.duracion_minutos * 60_000);
        if (start.getTime() <= Date.now() + 5 * 60_000) continue;
        if (periods.some((period) => overlaps(start, end, period))) continue;
        slots.push({ start: start.toISOString(), end: end.toISOString(), date });
      }
    }
  }
  return slots;
}
