// Public attribution only. Never used to grant access, set a price or identify an account.
const sources = ["hub","skool","instagram","facebook","linkedin","youtube","x","whatsapp","basketouch","telegram","threads","tiktok"];
export function scoutingRef(source:unknown,campaign:unknown){
  if(typeof source!=="string" || !sources.includes(source) || typeof campaign!=="string" || !/^[a-z0-9-]{1,120}$/.test(campaign)) return "";
  return "jl1_"+source+"_"+campaign;
}
export function scoutingAttribution(ref:unknown): Record<string,string>{
  if(typeof ref!=="string" || !ref) return {};
  const [,source,campaign]=ref.split("_");
  if(scoutingRef(source,campaign)!==ref) return {};
  return {utm_source:source,utm_campaign:campaign,utm_medium:source==="hub"?"email":"social"};
}

export function isScoutingLanding(path: unknown) {
  return typeof path === "string" && /^\/cursos\/scouting-del-analisis-al-plan-de-partido\/?$/.test(path);
}

// Las visitas con etiquetas usan exactamente la referencia validada del botón,
// aunque otra pestaña haya actualizado la cookie de atribución.
export function landingRef(search: string) {
  const params = new URLSearchParams(search);
  const sources = params.getAll("utm_source");
  const campaigns = params.getAll("utm_campaign");
  return sources.length === 1 && campaigns.length === 1
    ? scoutingRef(sources[0], campaigns[0])
    : "";
}

export function isScoutingAnalysis(path: unknown) {
  return typeof path === "string" && /^\/analisis\/del-video-al-entrenamiento\/?$/.test(path);
}
