// Public attribution only. Never used to grant access, set a price or identify an account.
const sources = ["hub","skool","instagram","facebook","linkedin","youtube","x","whatsapp","basketouch","telegram"];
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
