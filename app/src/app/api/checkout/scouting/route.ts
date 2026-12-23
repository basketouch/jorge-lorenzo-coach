import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase-admin";
import { SCOUTING_ID, SCOUTING_SLUG, LIMITED_KIND, UUID_RE, stripeClient, quoteScouting, reconcileScouting, markReservation, matchesReservation, expireReservation, type Reservation } from "@/lib/scouting-capacity";

const fail=(msg:string,status=409)=>NextResponse.json({error:msg},{status});
const messages:Record<string,string>={
  cerrado:"Las inscripciones aún no están abiertas.",
  agotado:"Las 30 plazas están agotadas.",
  espera:"Las plazas de este tramo están temporalmente reservadas. Vuelve a consultar en unos minutos.",
  precio_cambiado:"El precio ha cambiado. Actualiza la página para ver la tarifa vigente antes de continuar.",
  duplicada:"Ya hay una reserva pendiente para este correo. Utiliza la ventana de pago anterior o espera a que caduque.",
  pagada:"Ya hay una plaza confirmada para este correo. Inicia sesión para acceder al curso.",
  expirada:"La reserva ha caducado. Actualiza la página para iniciar una nueva.",
  conflicto:"La reserva no coincide. Actualiza la página.",
};
export async function GET() {
  const quote=await quoteScouting();
  if(quote.estado!=="cerrado") await reconcileScouting().catch(e=>console.error("Conciliación de aforo",e));
  return NextResponse.json(await quoteScouting(),{headers:{"Cache-Control":"no-store"}});
}
export async function POST(req:NextRequest) {
  try {
    const origin=process.env.SCOUTING_CHECKOUT_ORIGIN || "https://www.jorgelorenzo.coach";
    const source=req.headers.get("origin");
    if(source && ![origin,"https://jorgelorenzo.coach","https://www.jorgelorenzo.coach"].includes(source)) return fail("Origen no válido.",403);
    const body=await req.json();
    const id=typeof body.requestId==="string"?body.requestId:"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    const expected=body.expectedPrice;
    if(!UUID_RE.test(id)||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||!Number.isInteger(expected)) return fail("Introduce un correo válido y actualiza la tarifa.",400);
    const db=createAdminClient();
    const quote=await quoteScouting();
    if(quote.estado==="cerrado") return fail(messages.cerrado);
    await reconcileScouting().catch(e=>console.error("Conciliación de aforo",e));
    const {data:config,error:cfgError}=await db.from("curso_cupos").select("*").eq("curso_id",SCOUTING_ID).eq("habilitado",true).maybeSingle();
    if(cfgError||!config) return fail(messages.cerrado);
    const priceId=expected===config.preventa_precio?config.preventa_stripe:expected===config.ordinario_precio?config.ordinario_stripe:null;
    if(!priceId) return fail(messages.precio_cambiado);
    // Inspect the exact server-configured price before reserving a seat. No user-controlled price or discount.
    const stripe=stripeClient();
    const price=await stripe.prices.retrieve(priceId);
    if(!price.active||price.currency!=="eur"||price.unit_amount!==expected||price.type!=="one_time"||price.tax_behavior==="exclusive") return fail("El precio aún no está configurado correctamente.",503);
    if(price.tax_behavior!=="inclusive") {
      const settings=await stripe.tax.settings.retrieve();
      if(!["inclusive","inferred_by_currency"].includes(String(settings.defaults.tax_behavior))) return fail("El precio final aún no está configurado correctamente.",503);
    }
    const attribution:Record<string,string>={};
    try {
      const raw=JSON.parse(decodeURIComponent(req.cookies.get("growth_attribution")?.value||""));
      for(const k of ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","growth_project"]) if(typeof raw[k]==="string") attribution[k]=raw[k].slice(0,200);
    } catch {}
    const {data,error}=await db.rpc("curso_cupo_reservar",{p_slug:SCOUTING_SLUG,p_id:id,p_email_hash:createHash("sha256").update(email).digest("hex"),p_precio:expected,p_atribucion:attribution});
    if(error) throw new Error(error.message);
    if(data?.estado!=="reservada") return fail(messages[data?.estado]||"No hay plazas disponibles. Actualiza la página.");
    const r=data.reserva as Reservation;
    if(r.stripe_price_id!==priceId||r.precio!==expected) return fail(messages.precio_cambiado);
    if(r.stripe_session_id) {
      const s=await stripe.checkout.sessions.retrieve(r.stripe_session_id);
      if(!matchesReservation(r,s)) return fail("No se pudo validar la reserva.",503);
      if(s.status==="open" && s.url) return NextResponse.json({url:s.url});
      if(s.status==="expired") await expireReservation(s);
      return fail(s.payment_status==="paid"?messages.pagada:messages.expirada);
    }
    const expires=Math.floor(new Date(r.expira_en).getTime()/1000);
    // Stripe requires >=30 minutes. Never create a late session with an ambiguous or changed expiry.
    if(expires-Math.floor(Date.now()/1000)<1830) return fail("La reserva está en conciliación. No se realizará un nuevo cargo.",503);
    const session=await stripe.checkout.sessions.create({
      mode:"payment",payment_method_types:["card"],adaptive_pricing:{enabled:false},line_items:[{price:r.stripe_price_id,quantity:1}],
      customer_email:email,client_reference_id:r.id,
      metadata:{...(r.atribucion??{}),kind:LIMITED_KIND,slug:SCOUTING_SLUG,reserva_curso_id:r.id},
      expires_at:expires,automatic_tax:{enabled:true},tax_id_collection:{enabled:true},
      billing_address_collection:"required",customer_creation:"always",invoice_creation:{enabled:true},
      success_url:origin+"/gracias?session_id={CHECKOUT_SESSION_ID}",cancel_url:origin+"/cursos/"+SCOUTING_SLUG
    },{idempotencyKey:"scouting-seat-"+r.id});
    if(!matchesReservation(r,session)||!session.url || !(await markReservation(r.id,session.id,"pendiente"))) return fail("No se ha podido validar la reserva.",503);
    return NextResponse.json({url:session.url});
  } catch(e) {console.error("Checkout de scouting",e);return fail("No se pudo iniciar el pago. No vuelvas a pagar si ya tienes una sesión abierta; vuelve a intentarlo con el mismo correo.",503);}
}
