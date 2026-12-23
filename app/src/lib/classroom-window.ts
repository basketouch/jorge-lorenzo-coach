export type LiveLesson = {
  fecha_inicio: string;
  duracion_minutos: number;
  acceso_previo_minutos: number;
  estado: string;
};

export function classroomWindow(lesson: LiveLesson, isOwner: boolean, now: number) {
  if (lesson.estado === "cancelada" || lesson.estado === "finalizada") return { status: 410, error: "Este directo ha finalizado o se ha cancelado." } as const;
  const start = Date.parse(lesson.fecha_inicio);
  if (!["programada", "en_directo"].includes(lesson.estado) || !Number.isFinite(start) || !Number.isInteger(lesson.duracion_minutos) || lesson.duracion_minutos <= 0 || !Number.isInteger(lesson.acceso_previo_minutos) || lesson.acceso_previo_minutos < 0) return { status: 503, error: "La fecha del directo no está configurada." } as const;
  const opens = start - lesson.acceso_previo_minutos * 60_000;
  const closes = start + lesson.duracion_minutos * 60_000;
  if (now >= closes) return { status: 410, error: "El aula ya ha cerrado." } as const;
  if (!isOwner && now < opens) return { status: 423, error: "El aula todavía no está abierta." } as const;
  return { status: 200, closesAt: new Date(closes) } as const;
}
