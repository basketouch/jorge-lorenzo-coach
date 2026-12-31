import { isInternalTest } from "@/lib/admin-test";
import {openingAccess} from "@/lib/course-opening";
import { scoutingAttribution } from "@/lib/scouting-source";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import { SCOUTING_ID, SCOUTING_SLUG, checkoutForInvite, checkoutDecember, scoutingOffer } from "@/lib/scouting-payment-links";

export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if(req.headers.get("origin")!==req.nextUrl.origin&&req.headers.get("origin")!=="https://www.jorgelorenzo.coach")return new Response(null,{status:403});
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
    const offer = await scoutingOffer(access.priority,access.invitation);
    if(access.priority&&offer.estado==="disponible"&&offer.precio!==9999)return back();
    // Si cambia el precio, volver a la ficha para que el cliente confirme el nuevo importe.
    if (offer.estado !== "disponible" || String(offer.precio) !== req.nextUrl.searchParams.get("price")) return back();
    // Never open a live link or reserve an invitation/seat for an admin preview.
    if (await isInternalTest()) {
      return NextResponse.redirect(new URL("/admin/ventas/prueba?curso="+SCOUTING_ID,req.url),303);
    }
    const target=access.priority
      ?access.invitation&&await checkoutForInvite(access.invitation,ref&&tags.utm_campaign?ref:undefined)
      :offer.precio===9999?await checkoutDecember(ref&&tags.utm_campaign?ref:undefined):offer.url;
    if(!target)return back();
    const checkout=new URL(target);
    if(offer.precio===12000&&ref && tags.utm_campaign) checkout.searchParams.set("client_reference_id",ref);
    const response = NextResponse.redirect(checkout, 303);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return back();
  }
}
