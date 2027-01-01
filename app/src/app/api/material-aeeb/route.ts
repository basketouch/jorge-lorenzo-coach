import { NextResponse } from "next/server";
import { MARKETING_CONSENT_VERSION } from "@/lib/marketing-consent";
import { verifyLead } from "@/lib/verify-lead";

export async function POST(request: Request) {
  const data = await request.json().catch(() => null);
  const nombre = typeof data?.nombre === "string" ? data.nombre.trim() : "";
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!nombre || nombre.length > 80 || /[\r\n]/.test(nombre) || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof data?.consentimiento !== "boolean") {
    return NextResponse.json({ok:false}, {status:400});
  }
  const blocked = await verifyLead(request, "preview", data.turnstileToken);
  if (blocked) return blocked;
  const endpoint = process.env.HUB_CONTACT_EVENTS_URL;
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  const unavailable = () => NextResponse.json({ok:false}, {status:503});
  if (!endpoint || !secret) return unavailable();
  try {
    const response = await fetch(endpoint, {
      method:"POST", cache:"no-store", signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json", Authorization:`Bearer ${secret}`},
      body:JSON.stringify({
        project:"jorge_lorenzo_coach", event_type:"contact_upsert", event_id:crypto.randomUUID(),
        email, first_name:nombre, preferred_language:"es", source:"jorgelorenzo.coach/colaboraciones/aeeb",
        // No marcar la casilla no revoca ni otorga permisos anteriores.
        ...(data.consentimiento ? {email_marketing_consent:true, consent_text_version:MARKETING_CONSENT_VERSION} : {}),
        payload:{contact_list:"aeeb-2027",asset:"sesion-y-plantilla-estadistica",interest:"laboratorio-2526",
          marketing_opt_in:data.consentimiento,utm_campaign:"aeeb"}
      })
    });
    if (!response.ok || (await response.json()).ok !== true) return unavailable();
    return NextResponse.json({ok:true});
  } catch {
    return unavailable();
  }
}
