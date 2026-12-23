import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase-admin";
import { SCOUTING_ID, SCOUTING_SLUG, SCOUTING_PRICES, LIMITED_KIND } from "@/lib/scouting-capacity";
import { createClient } from "@/lib/supabase-server";
import { avisoEntidad, buscarEntidad } from "@/lib/entidad-origen";
import { BF_PROMO_CODE, isBlackFridayOfferOpen } from "@/lib/black-friday";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);

export async function POST(req: NextRequest) {
  try {
  const { priceId, metadata, promotionCode } = await req.json();

  if (!priceId) {
    return NextResponse.json({ error: "priceId requerido" }, { status: 400 });
  }

  // Obtener email del usuario si está logueado
  let customerEmail: string | undefined;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user?.email) customerEmail = user.email;
  } catch { /* anónimo */ }

  const origin = req.headers.get("origin") ?? "https://www.jorgelorenzo.coach";
  let attribution: Record<string, string> = {};
  try { attribution = JSON.parse(decodeURIComponent(req.cookies.get("growth_attribution")?.value || "")); } catch {}

  // Protect the capped course from generic checkout paths, including attribution overrides.
  const finalMeta = { ...(metadata ?? {}), ...attribution };
  if (SCOUTING_PRICES.includes(priceId) || [metadata?.slug, finalMeta.slug].includes(SCOUTING_SLUG) ||
      metadata?.kind === LIMITED_KIND || finalMeta.kind === LIMITED_KIND || metadata?.reserva_curso_id || finalMeta.reserva_curso_id) {
    return NextResponse.json({error:"Usa la inscripción oficial del curso de scouting."},{status:400});
  }
  const admin = createAdminClient();
  if (typeof finalMeta.slug === "string" && finalMeta.slug) {
    const {data,error}=await admin.from("cursos").select("id").eq("slug",finalMeta.slug).maybeSingle();
    if(error) return NextResponse.json({error:"No se pudo validar el producto."},{status:503});
    if(data?.id===SCOUTING_ID) return NextResponse.json({error:"Usa la inscripción oficial del curso de scouting."},{status:400});
  }
  if (finalMeta.modulo_id != null) {
    const moduleId=parseInt(String(finalMeta.modulo_id),10);
    if(Number.isFinite(moduleId)){
      const {data,error}=await admin.from("modulos").select("curso_id").eq("id",moduleId).maybeSingle();
      if(error) return NextResponse.json({error:"No se pudo validar el módulo."},{status:503});
      if(data?.curso_id===SCOUTING_ID) return NextResponse.json({error:"Los módulos de scouting no se venden por separado."},{status:400});
    }
  }

  if (promotionCode === BF_PROMO_CODE && !isBlackFridayOfferOpen()) {
    return NextResponse.json({ error: "La oferta de Black Friday no está disponible." }, { status: 400 });
  }

  let promotionCodeId: string | undefined;
  if (typeof promotionCode === "string" && promotionCode) {
    const found = await getStripe().promotionCodes.list({ code: promotionCode, active: true, limit: 1 });
    if (!found.data[0]) return NextResponse.json({ error: "La promoción no está disponible." }, { status: 400 });
    promotionCodeId = found.data[0].id;
  }
  // Compra desde la página de una entidad: se avisa en el pago de que la entidad puede recibir el informe de visionado.
  const entidad = buscarEntidad(metadata?.entidad);
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: customerEmail,
    metadata: finalMeta,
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
