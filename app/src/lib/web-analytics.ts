import { isScoutingAnalysis, isScoutingLanding, landingRef } from "@/lib/scouting-source";
import { readConsent } from "@/lib/consent";

// Medición propia de visitas y clics (se envía al Hub). Solo si la persona ha aceptado las cookies de medición.
const ANON_KEY = "jl_anon_id_v1";

function anonymousId(): string | null {
  try {
    let id = window.localStorage.getItem(ANON_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function trackWeb(event: "page_viewed" | "cta_clicked" | "video_progress", extra?: { cta_name?: string; video_id?: string; playback_id?: string; seconds?: number; percent?: number }) {
  if (typeof window === "undefined" || readConsent() !== "accepted") return;
  const scouting = isScoutingLanding(window.location.pathname) || isScoutingAnalysis(window.location.pathname);
  if (scouting && new URLSearchParams(window.location.search).get("preview") === "1") return;
  const course_ref = scouting ? landingRef(window.location.search) : undefined;
  const anonymous_id = anonymousId();
  if (!anonymous_id) return;
  const body = JSON.stringify({ event_name: event, anonymous_id, path: window.location.pathname, course_ref, ...extra });
  try {
    void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* la medición nunca debe romper la página */
  }
}

/** Borra el identificador anónimo (al rechazar las cookies después de haberlas aceptado). */
export function forgetAnonymousId() {
  try {
    window.localStorage.removeItem(ANON_KEY);
  } catch {
    /* sin almacenamiento */
  }
}
