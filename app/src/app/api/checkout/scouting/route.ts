import {openingAccess} from "@/lib/course-opening";
import { scoutingAttribution } from "@/lib/scouting-source";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import { SCOUTING_ID, SCOUTING_SLUG, scoutingOffer } from "@/lib/scouting-payment-links";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const page = new URL("/cursos/" + SCOUTING_SLUG, req.url);
  const ref = req.nextUrl.searchParams.get("ref");
  const tags = scoutingAttribution(ref);
  if(tags.utm_source && tags.utm_campaign) {
    page.searchParams.set("utm_source",tags.utm_source);
    page.searchParams.set("utm_campaign",tags.utm_campaign);
  }
  const back = () => NextResponse.redirect(page, 303);
  try {
    const { data: curso, error } = await createAdminClient().from("cursos")
      .select("activo,en_venta,fecha_apertura,fecha_cierre").eq("id", SCOUTING_ID).eq("slug",SCOUTING_SLUG).maybeSingle();
    if (error || !curso?.activo) return back();
    const open = (curso.en_venta || (curso.fecha_apertura && new Date(curso.fecha_apertura) <= new Date())) &&
      !(curso.fecha_cierre && new Date(curso.fecha_cierre) <= new Date());
    if (!open) return back();
    const access=await openingAccess(SCOUTING_SLUG);
    if(!access.allowed)return back();
    const offer = await scoutingOffer();
    if(access.priority&&offer.estado==="disponible"&&offer.precio!==9999)return back();
    // Si cambia el precio, volver a la ficha para que el cliente confirme el nuevo importe.
    if (offer.estado !== "disponible" || String(offer.precio) !== req.nextUrl.searchParams.get("price")) return back();
    const checkout = new URL(offer.url);
    if(access.email)checkout.searchParams.set("locked_prefilled_email",access.email);
    if(ref && tags.utm_campaign) checkout.searchParams.set("client_reference_id",ref);
    const response = NextResponse.redirect(checkout, 303);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return back();
  }
}
