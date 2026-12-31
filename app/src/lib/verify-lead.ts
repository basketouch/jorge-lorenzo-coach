import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";

const allowed = new Set(["jorgelorenzo.coach", "www.jorgelorenzo.coach"]);
type Action = "preview" | "newsletter" | "bf_aviso" | "bf_lead";

export async function verifyLead(request: Request, action: Action, token: unknown) {
  const denied = () => NextResponse.json({error: "No se pudo verificar el alta. Inténtalo de nuevo."}, {status: 403});
  const unavailable = () => NextResponse.json({error: "Verificación no disponible. Vuelve a intentarlo en unos minutos."}, {status: 503});
  try {
    // Switching providers is a deployment decision, never a request parameter.
    if (!process.env.NEXT_PUBLIC_LEAD_WIDGET) {
      return (await checkBotId()).isBot ? denied() : null;
    }
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret) return unavailable();
    const host = new URL(request.url).hostname;
    if (!allowed.has(host) || typeof token !== "string" || !token.trim() || token.length > 2048) return denied();
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(5000),
      body: new URLSearchParams({secret, response: token}),
    });
    if (!response.ok) return unavailable();
    const result = await response.json();
    return result.success === true && result.action === action && result.hostname === host ? null : denied();
  } catch {
    return unavailable();
  }
}
