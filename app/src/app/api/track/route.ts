import { analysisVideoId } from "@/lib/analysis-video";
import { isScoutingAnalysis, isScoutingLanding, scoutingAttribution } from "@/lib/scouting-source";
import { NextRequest, NextResponse } from "next/server";
import { collaborationSlug, collaborationVideos } from "@/lib/collaboration-analytics";
import { createAdminClient } from "@/lib/supabase-admin";
import { isInternalTest } from "@/lib/admin-test";

// Reenvía al Hub las visitas y clics con la referencia de la ficha o la cookie `growth_attribution`.
// El token de ingesta se queda en el servidor. Sin UTM de campaña no se registra nada.
const EVENTS = ["page_viewed", "cta_clicked", "video_progress"];
const CTA_NAMES = ["trial", "download", "course_buy"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const conversionsUrl = process.env.GROWTH_HUB_INGEST_URL;
  const token = process.env.GROWTH_HUB_INGEST_TOKEN;

  const body = await req.json().catch(() => null);
  if (!body || !EVENTS.includes(body.event_name) || typeof body.anonymous_id !== "string" || !UUID.test(body.anonymous_id)) {
    return NextResponse.json({ error: "Evento no válido" }, { status: 400 });
  }
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : null;
  if (path?.startsWith("/admin")) return NextResponse.json({ ok: true });

  let attribution: Record<string, string> = {};
  try {
    attribution = JSON.parse(decodeURIComponent(req.cookies.get("growth_attribution")?.value || ""));
  } catch {
    /* sin atribución */
  }
  const analysis = isScoutingAnalysis(path);
  if (analysis || isScoutingLanding(path)) {
    const direct = scoutingAttribution(body.course_ref);
    if (direct.utm_campaign) {
      // No heredar utm_content de otra pestaña o campaña.
      const content = attribution?.utm_campaign === direct.utm_campaign && attribution?.utm_source === direct.utm_source
        ? attribution.utm_content : undefined;
      attribution = direct;
      if (content) attribution.utm_content = content;
    }
    if ((analysis || attribution?.utm_campaign) && await isInternalTest()) return NextResponse.json({ ok: true, skipped: "prueba interna" });
  }
  if (analysis) {
    const id = await analysisVideoId();
    if (!id) return NextResponse.json({ ok: true });
    const video = body.event_name === "video_progress";
    const click = body.event_name === "cta_clicked";
    if ((click && body.cta_name !== "course_program") ||
        (video && (body.video_id !== id || typeof body.playback_id !== "string" ||
          !UUID.test(body.playback_id) || !Number.isInteger(body.seconds) ||
          body.seconds < 0 || body.seconds > 86400 || !Number.isInteger(body.percent) ||
          body.percent < 0 || body.percent > 100))) {
      return NextResponse.json({ error: "Evento no válido" }, { status: 400 });
    }
    const tag = (key: string) => typeof attribution?.[key] === "string" ? attribution[key].slice(0,120) : null;
    const { error } = await createAdminClient().from("analysis_events").insert({
      path, event_name: click ? "course_program" : body.event_name, anonymous_id: body.anonymous_id,
      source: tag("utm_source"), campaign: tag("utm_campaign"), content: tag("utm_content"),
      video_id: id, playback_id: video ? body.playback_id : null,
      seconds: video ? body.seconds : null, percent: video ? body.percent : null,
    });
    if (error) console.error("Error en analítica de vídeo", error.code);
    // Solo la visita llega al Hub. Ver el programa no equivale a iniciar una compra.
    if (video || click) return NextResponse.json({ ok: !error }, { status: error ? 500 : 200 });
  }
  const entity = collaborationSlug(path);
  if (entity) {
    if (await isInternalTest()) return NextResponse.json({ ok: true, skipped: "prueba interna" });
    const video = body.event_name === "video_progress";
    if (video && (!collaborationVideos(entity.slug).some(v => v.id === body.video_id) ||
      typeof body.playback_id !== "string" || !UUID.test(body.playback_id) ||
      !Number.isInteger(body.seconds) || body.seconds < 0 || body.seconds > 86400 ||
      !Number.isInteger(body.percent) || body.percent < 0 || body.percent > 100)) {
      return NextResponse.json({ error: "Visionado no válido" }, { status: 400 });
    }
    const { error } = await createAdminClient().from("collaboration_analytics").insert({
      entity: entity.slug, event_name: body.event_name, anonymous_id: body.anonymous_id,
      campaign: typeof attribution.utm_content === "string" ? attribution.utm_content.slice(0,120) : "sin envío",
      video_id: video ? body.video_id : null, playback_id: video ? body.playback_id : null,
      seconds: video ? body.seconds : null, percent: video ? body.percent : null,
    });
    if (error) console.error("No se pudo registrar analítica de colaboración", error.code);
    if (video) return NextResponse.json({ ok: !error }, { status: error ? 500 : 200 });
  }
  if (body.event_name === "video_progress" || !conversionsUrl || !token || !attribution?.utm_campaign) return NextResponse.json({ ok: true });

  const url = conversionsUrl.replace(/\/conversions\/?$/, "/web-events");
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        project: "jorge_lorenzo_coach",
        event_name: body.event_name,
        anonymous_id: body.anonymous_id,
        path,
        cta_name: CTA_NAMES.includes(body.cta_name) ? body.cta_name : undefined,
        utm_source: attribution.utm_source,
        utm_medium: attribution.utm_medium,
        utm_campaign: attribution.utm_campaign,
        utm_content: attribution.utm_content,
      }),
    });
    if (!response.ok) console.error("No se pudo registrar el evento en el Hub", response.status);
  } catch (error) {
    console.error("No se pudo registrar el evento en el Hub", error);
  }
  return NextResponse.json({ ok: true });
}
