import { entidades } from "@/data/entidades";

export const COLLAB_VIDEO_EXAMPLES = [
  { id: "1fb67132-41e2-44f4-b0ea-f527aa066a85", title: "Defensa Show · Defensa del bloqueo directo" },
  { id: "d6446f73-61b6-4524-9464-e93f5187b13e", title: "Sistemas para tiradores · Sistemas de ataque" },
];

export function collaborationSlug(path: string | null) {
  const slug = path?.match(/^\/(?:colaboraciones|entidades)\/([a-z0-9-]+)\/?$/)?.[1];
  return entidades.find(e => e.slug === slug && slug !== "ejemplo");
}

export function collaborationVideos(slug: string) {
  const personal = entidades.find(e => e.slug === slug)?.videoPersonal;
  return [...(personal ? [{ id: personal.id, title: personal.titulo }] : []), ...COLLAB_VIDEO_EXAMPLES];
}
