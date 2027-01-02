import { LAB_PLAN, installmentsSchemaReady } from "@/lib/course-installments/model";
import { planStore } from "@/lib/course-installments/store";
import {openingAccess} from "@/lib/course-opening";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { aeebPromotion } from "@/lib/aeeb-promotion";
import { isInternalTest } from "@/lib/admin-test";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";
import { SCOUTING_ID, SCOUTING_SLUG, isScoutingPrice } from "@/lib/scouting-payment-links";
import { avisoEntidad, buscarEntidad } from "@/lib/entidad-origen";
import { BF_PROMO_CODE, isBlackFridayOfferOpen } from "@/lib/black-friday";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: NextRequest) {
  try {
  const { priceId, metadata, promotionCode } = await req.json();

  if (typeof priceId !== "string" || !/^price_[A-Za-z0-9]+$/.test(priceId)) {
    return NextResponse.json({ error: "priceId requerido" }, { status: 400 });
  }

  // Obtener email del usuario si está logueado
  let customerEmail: string | undefined;
  let customerUserId: string | undefined;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.email) { customerEmail = user.email; customerUserId=user.id; }
  } catch { /* anónimo */ }

  const origin = process.env.VERCEL_ENV === "preview" ? req.nextUrl.origin : "https://www.jorgelorenzo.coach";
  let attribution: Record<string, string> = {};
  try { attribution = JSON.parse(decodeURIComponent(req.cookies.get("growth_attribution")?.value || "")); } catch {}

  const finalMetadata: Record<string,string> = {};
  for (const key of ["utm_source","utm_medium","utm_campaign","utm_content"]) {
    if (typeof attribution?.[key] === "string") finalMetadata[key] = attribution[key].slice(0,500);
  }
  if (isScoutingPrice(priceId) || metadata?.slug === SCOUTING_SLUG) return NextResponse.json({error:"Usa la ficha de inscripción de scouting."},{status:400});
  const admin = createAdminClient();
  const entidad = buscarEntidad(metadata?.entidad);
  const ahora = Date.now();
  if (metadata?.modulo_id != null) {
    const id = Number(metadata.modulo_id);
    if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({error:"Módulo inválido"},{status:400});
    const {data,error} = await admin.from("modulos").select("curso_id,stripe_price_id,fecha_apertura,fecha_cierre_venta,cursos!inner(activo)").eq("id",id).eq("cursos.activo",true).maybeSingle();
    if (error) return NextResponse.json({error:"No se pudo validar el módulo."},{status:500});
    if (!data || data.curso_id === SCOUTING_ID || data.stripe_price_id !== priceId || !data.fecha_apertura || Date.parse(data.fecha_apertura)>ahora || (data.fecha_cierre_venta && Date.parse(data.fecha_cierre_venta)<=ahora))
      return NextResponse.json({error:"Módulo o precio inválido"},{status:400});
    const parent=await admin.from("cursos").select("slug").eq("id",data.curso_id).single();
    if(!parent.data||(await openingAccess(parent.data.slug)).priority)return NextResponse.json({error:"Módulo no disponible"},{status:403});
    finalMetadata.modulo_id = String(id);
  } else {
    if (typeof metadata?.slug !== "string") return NextResponse.json({error:"Curso obligatorio"},{status:400});
    const {data,error} = await admin.from("cursos").select("id,slug,stripe_price_id,activo,en_venta,fecha_apertura,fecha_cierre").eq("slug",metadata.slug).maybeSingle();
    if (error) return NextResponse.json({error:"No se pudo validar el curso"},{status:500});
    if (!data || data.id === SCOUTING_ID || data.stripe_price_id !== priceId) return NextResponse.json({error:"Curso o precio inválido"},{status:400});
    // Only in the isolated pilot, prevent a signed-in student from paying the
    // full price on top of a reserved or active installment plan. No live changes.
    if(installmentsSchemaReady()&&data.id===LAB_PLAN.courseId&&customerUserId&&await planStore().byUser(customerUserId)){
      return NextResponse.json({error:"Ya tienes un plan de pago del Laboratorio. Consúltalo en Mi cuenta."},{status:409});
    }
    const special = data.activo && data.slug === "laboratorio-2526" && ((promotionCode === BF_PROMO_CODE && isBlackFridayOfferOpen()) || (entidad?.codigo && promotionCode === entidad.codigo));
    const abierto = data.activo && (data.en_venta || (data.fecha_apertura && Date.parse(data.fecha_apertura)<=ahora)) && (!data.fecha_cierre || Date.parse(data.fecha_cierre)>ahora);
    if (!special && !abierto) return NextResponse.json({error:"Curso no disponible para compra"},{status:400});
    const access=await openingAccess(data.slug);
    if(!access.allowed)return NextResponse.json({error:"Abre tu invitación de acceso anticipado"},{status:403});
    if("capacity" in access&&access.capacity){
      if(promotionCode)return NextResponse.json({error:"Este curso tiene un precio fijo."},{status:400});
      if (await isInternalTest()) return NextResponse.json({url:"/admin/ventas/prueba?curso="+data.id});
      const {limitedCheckout}=await import("@/lib/course-capacity");
      const url=await limitedCheckout(getStripe(),data.slug,access.priority,access.invitation,
        access.priority?access.email:customerEmail,priceId,access.amount!,finalMetadata);
      return url?NextResponse.json({url}):NextResponse.json({error:"No quedan plazas disponibles en esta fase."},{status:409});
    }
    if(access.priority)customerEmail=access.email;
    finalMetadata.slug = data.slug;
  }

  if (promotionCode === BF_PROMO_CODE && !isBlackFridayOfferOpen()) {
    return NextResponse.json({ error: "La oferta de Black Friday no está disponible." }, { status: 400 });
  }

  let promotionCodeId: string | undefined;
  if (typeof promotionCode === "string" && promotionCode) {
    if (promotionCode.toUpperCase() === "AEEB") {
      if (entidad?.slug !== "aeeb" || finalMetadata.slug !== "laboratorio-2526" || metadata?.modulo_id != null) {
        return NextResponse.json({ error: "La promoción no está disponible para este curso." }, { status: 400 });
      }
      promotionCodeId = await aeebPromotion(getStripe(), priceId) ?? undefined;
    } else {
      const found = await getStripe().promotionCodes.list({ code: promotionCode, active: true, limit: 1 });
      promotionCodeId = found.data[0]?.id;
    }
    if (!promotionCodeId) return NextResponse.json({ error: "La promoción no está disponible." }, { status: 400 });
  }
  // Compra desde la página de una entidad: se avisa en el pago de que la entidad puede recibir el informe de visionado.
  if (entidad) {
    finalMetadata.entidad = entidad.slug;
    if (await isInternalTest()) finalMetadata.internal_test = "true";
  }
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: customerEmail,
    metadata: finalMetadata,
    ...(promotionCodeId ? { discounts: [{ promotion_code: promotionCodeId }] } : { allow_promotion_codes: true }),
    ...(entidad && !entidad.sinNotaHoras ? { custom_text: { submit: { message: avisoEntidad(entidad) } } } : {}),
    automatic_tax: { enabled: true },
    tax_id_collection: { enabled: true },
    // Factura de Stripe en cada compra (con dirección y NIF opcional) en lugar de solo recibo.
    billing_address_collection: "required",
    customer_creation: "always",
    invoice_creation: { enabled: true },
    success_url: `${origin}/gracias?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/cursos`,
  });

  return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Error creando checkout", error);
    const message = error instanceof Error ? error.message : "No se pudo crear el checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
