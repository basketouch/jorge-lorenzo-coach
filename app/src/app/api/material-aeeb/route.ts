import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { MARKETING_CONSENT_VERSION } from "@/lib/marketing-consent";
import { verifyLead } from "@/lib/verify-lead";

const cookieName = "aeeb_2027_material";
const lifetime = 30 * 24 * 3600;
const privateHeaders = {"Cache-Control":"private, no-store", "X-Robots-Tag":"noindex"};
function sign(expiry: string, secret: string) {
  return createHmac("sha256", secret).update("aeeb-2027:material:" + expiry).digest("hex");
}
function hasAccess(req: NextRequest) {
  const secret = process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET;
  const match = /^(\d{10})\.([0-9a-f]{64})$/.exec(req.cookies.get(cookieName)?.value ?? "");
  if (!secret || !match || Number(match[1]) <= Date.now()/1000) return false;
  return timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1],secret)));
}
const videos = [
  { title: "Calentamiento", url: "https://youtu.be/stsVkpwYfu8" },
  { title: "Superioridades", url: "https://youtu.be/0mQVaavD93Y" },
  { title: "Normas defensivas", url: "https://youtu.be/dwnH5onuoyk" },
];

export async function GET(req: NextRequest) {
  const registered = hasAccess(req);
  const archivo = req.nextUrl.searchParams.get("archivo");
  if (!archivo) return NextResponse.json({registered, videos: registered ? videos : []}, {headers:privateHeaders});
  if (!registered) return new Response(null, {status:403, headers:privateHeaders});
  if (archivo !== "valoracion" && archivo !== "entreno") return new Response(null, {status:404, headers:privateHeaders});
  const filename = archivo === "entreno" ? "Hoja-de-Entreno.xlsx" : "Valoracion-ofensiva-AEEB.xlsx";
  const file = archivo === "entreno"
    ? await readFile(join(process.cwd(), "src/material-aeeb/Hoja-de-Entreno.xlsx"))
    : await readFile(join(process.cwd(), "src/material-aeeb/Valoracion-ofensiva-AEEB.xlsx"));
  return new Response(new Uint8Array(file), {headers:{
    ...privateHeaders,
    "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition":`attachment; filename="${filename}"`,
    "X-Content-Type-Options":"nosniff"
  }});
}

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
    const result = NextResponse.json({ok:true, videos}, {headers:privateHeaders});
    const expiry = String(Math.floor(Date.now()/1000) + lifetime);
    result.cookies.set(cookieName, expiry+"."+sign(expiry,secret), {
      maxAge:lifetime, path:"/api/material-aeeb", httpOnly:true, secure:true, sameSite:"lax"
    });
    return result;
  } catch {
    return unavailable();
  }
}
