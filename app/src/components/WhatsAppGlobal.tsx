"use client";

import { usePathname } from "next/navigation";
import WhatsAppFlotante from "./WhatsAppFlotante";

// Rutas sin botón: zonas privadas o de compra, la bio (ya tiene su icono) y las páginas de entidad
// (llevan su propio botón con el mensaje de la entidad).
const SIN_BOTON = ["/admin", "/login", "/nueva-contrasena", "/cuenta", "/gracias", "/video", "/whatsapp", "/english", "/colaboraciones", "/certificado", "/bio", "/drills/activar"];

function mensajeSegunRuta(ruta: string): string {
  if (ruta.replace(/\/$/, "") === "/cursos/scouting-del-analisis-al-plan-de-partido") {
    return "Hola Jorge, tengo una duda sobre el curso de Scouting de baloncesto";
  }
  if (ruta.startsWith("/black-friday-laboratorio") || ruta.startsWith("/el-laboratorio") || ruta.startsWith("/cursos")) {
    return "Hola Jorge, tengo una duda sobre el Laboratorio del Entrenador";
  }
  if (ruta.startsWith("/comunidad")) return "Hola Jorge, tengo dudas sobre qué plan de la comunidad me conviene";
  if (ruta.startsWith("/mentoria")) return "Hola Jorge, tengo una duda sobre la mentoría";
  return "Hola Jorge, quiero hacerte una pregunta";
}

export default function WhatsAppGlobal() {
  const ruta = usePathname() ?? "/";
  if (SIN_BOTON.some((p) => ruta === p || ruta.startsWith(p + "/"))) return null;
  // El aula del curso (/cursos/{slug}/entrada) es zona de alumnos.
  if (/^\/cursos\/[^/]+\/entrada/.test(ruta)) return null;
  return <WhatsAppFlotante mensaje={mensajeSegunRuta(ruta)} />;
}
