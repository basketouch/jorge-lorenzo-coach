import { calendario } from "./scouting-horas";
import { definirEdicion } from "./asistencia-curso";

export const scouting = definirEdicion({
  cursoId: 6,
  nombre: "Scouting",
  sesiones: calendario,
  directo: 80,
  grabacion: 90,
});
