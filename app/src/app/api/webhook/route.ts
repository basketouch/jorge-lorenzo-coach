import { scoutingAttribution } from "@/lib/scouting-source";
import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {giftReference,giftIntentDigest} from "@/lib/course-gifts";
import crypto from "crypto";
import { reportClientToHub } from "@/lib/hub-client-event";
import { sendAccessEmail } from "@/lib/access-email";
import { findAuthUserByEmail } from "@/lib/find-auth-user";
import { buscarEntidad } from "@/lib/entidad-origen";
import { SCOUTING_ID, SCOUTING_SLUG, scoutingSession, verifyScoutingPayment } from "@/lib/scouting-payment-links";
import { dispatchCoursePurchase } from "@/lib/course-purchase-outbox";
import { isScoutingPrice } from "@/lib/scouting-payment-links";

const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);

async function reportGrowthConversion(session: Stripe.Checkout.Session) {
  const url = process.env.GROWTH_HUB_INGEST_URL;
  const token = process.env.GROWTH_HUB_INGEST_TOKEN;
  const meta = session.metadata || {};
  if (!url || !token) return;
  // Toda compra de curso se envía al Hub, también la que llega sin UTM (enlace directo, sin cookie de
  // atribución o sin `growth_project` en los metadatos): así el total de ventas cuadra con Stripe. Las
  // que no traen campaña quedan con los UTM vacíos y se marcan en `metadata`.
  const base = {
    project: "jorge_lorenzo_coach", provider: "stripe", provider_event_id: session.id,
    transaction_id: typeof session.payment_intent === "string" ? session.payment_intent : null,
    utm_source: meta.utm_source, utm_medium: meta.utm_medium, utm_campaign: meta.utm_campaign, utm_content: meta.utm_content,
    amount_minor: session.amount_total, currency_code: session.currency?.toUpperCase(), occurred_at: new Date((session.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    metadata: { product_slug: meta.slug ?? null, ...(meta.utm_campaign ? {} : { sin_utm: true }) },
  };
  for (const event_type of ["checkout_completed", "subscription_paid"]) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...base, event_type, dedupe_key: `stripe:${session.id}:${event_type}` }), signal: AbortSignal.timeout(5_000) });
    if (!response.ok) console.error("No se pudo atribuir conversión en Hub", response.status);
  }
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const sig = req.headers.get("stripe-signature") ?? "";
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(rawBody, sig, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Full refund or definitively lost dispute revokes only its own gift entitlement,
  // even when delivered before the paid webhook. An open/won dispute is not a reversal.
  if(event.type==="charge.refunded"||event.type==="charge.dispute.closed"){
    const reversed=event.type==="charge.refunded"?event.data.object as Stripe.Charge:event.data.object as Stripe.Dispute;
    if(event.type==="charge.refunded"){
      const charge=reversed as Stripe.Charge;
      if(!charge.refunded||charge.amount_refunded<charge.amount)return NextResponse.json({ok:true});
    }else if((reversed as Stripe.Dispute).status!=="lost")return NextResponse.json({ok:true});
    if(!reversed.livemode&&(process.env.VERCEL_ENV==="production"||process.env.COURSE_TEST_FULFILLMENT!=="1"))return NextResponse.json({ok:true,testSkipped:true});
    const paymentIntent=typeof reversed.payment_intent==="string"?reversed.payment_intent:reversed.payment_intent?.id;
    if(!paymentIntent)return NextResponse.json({ok:true});
    try{
      const sessions=await getStripe().checkout.sessions.list({payment_intent:paymentIntent,limit:10});
      if(sessions.has_more)return NextResponse.json({error:"Reembolso pendiente de reconciliación"},{status:503});
      for(const refunded of sessions.data){
        if(!giftReference(refunded.client_reference_id))continue;
        const hash=giftIntentDigest(refunded.client_reference_id);
        if(!hash||!scoutingSession(refunded)||refunded.amount_total!==12000||refunded.currency!=="eur")
          return NextResponse.json({error:"Reembolso de regalo no verificado"},{status:409});
        const db=createAdminClient();
        const {data:intent,error:intentError}=await db.from("gift_checkout_intents").select("token_hash").eq("token_hash",hash).maybeSingle();
        if(intentError||!intent)return NextResponse.json({error:"Intención de regalo no verificada"},{status:503});
        const {data,error}=await db.rpc("revoke_course_gift",{p_session_id:refunded.id});
        if(error||!data)return NextResponse.json({error:"Reembolso de regalo pendiente"},{status:503});
      }
      return NextResponse.json({ok:true});
    }catch{return NextResponse.json({error:"Reembolso pendiente de reconciliación"},{status:503});}
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return NextResponse.json({ ok: true });
  }

  const signedSession=event.data.object as Stripe.Checkout.Session;
  // El piloto de dos cobros tiene su webhook aislado y nunca matricula por este circuito.
  if(signedSession.metadata?.kind==="lab_two_payments_test"||signedSession.metadata?.kind==="lab_two_payments_v1")return NextResponse.json({ok:true});
  const sessionId=signedSession.id;
  const signedLive=typeof signedSession.livemode==="boolean"?signedSession.livemode:event.livemode;
  if(typeof sessionId!=="string"||!/^cs_(live|test)_[A-Za-z0-9_]+$/.test(sessionId)||typeof signedLive!=="boolean")
    return NextResponse.json({error:"Sesión de pago no válida"},{status:409});
  // Los entornos de preview pueden compartir datos reales; pruebas de acceso solo en DB aislada y con opt-in.
  if(!signedLive&&(process.env.VERCEL_ENV==="production"||process.env.COURSE_TEST_FULFILLMENT!=="1"))return NextResponse.json({ok:true,testSkipped:true});
  if((signedSession.status&&signedSession.status!=="complete")||(signedSession.mode&&signedSession.mode!=="payment")||
     (signedSession.payment_status&&signedSession.payment_status!=="paid"))return NextResponse.json({ok:true,pending:true});
  let session=signedSession;
  // The existing Stripe endpoint uses an older event version. Canonical retrieval with the
  // current SDK prevents a missing payment_link/client_reference_id being mistaken for
  // an ordinary purchase. Signed raw identifiers must still agree with retrieved data.
  if(giftReference(signedSession.client_reference_id)||signedSession.client_reference_id===undefined||
     signedSession.payment_link===undefined||scoutingSession(signedSession)?.price===12000||
     !signedSession.status||!signedSession.mode||!signedSession.payment_status){
    try{
      session=await getStripe().checkout.sessions.retrieve(sessionId);
      if(session.id!==sessionId||session.livemode!==signedLive||
         (signedSession.client_reference_id&&session.client_reference_id!==signedSession.client_reference_id))
        return NextResponse.json({error:"Sesión de pago no coincide"},{status:409});
    }catch{return NextResponse.json({error:"No se pudo verificar la sesión de pago"},{status:503});}
  }
  if(session.status!=="complete"||session.mode!=="payment"||session.payment_status!=="paid")return NextResponse.json({ok:true,pending:true});
  const customerEmail = session.customer_details?.email ?? session.customer_email ?? null;
  const customerName = session.customer_details?.name ?? "";
  const scouting = Boolean(scoutingSession(session));
  const metadata: Record<string,string> = scouting ? { ...(session.metadata ?? {}), slug: SCOUTING_SLUG } : (session.metadata ?? {});
  if (scouting) Object.assign(metadata, scoutingAttribution(session.client_reference_id));
  const gift = giftReference(session.client_reference_id);
  const giftHash = giftIntentDigest(session.client_reference_id);
  // Recognized gift payments never fall through into buyer enrolment. Invalid references require reconciliation.
  if(gift&&(!giftHash||!scouting||session.amount_total!==12000))return NextResponse.json({error:"Referencia de regalo no verificada"},{status:409});
  const productSlug = metadata.slug ?? null;
  const moduloId = scouting ? null : (metadata.modulo_id ? Number(metadata.modulo_id) : null);
  if (moduloId !== null && (!Number.isSafeInteger(moduloId) || moduloId <= 0)) return NextResponse.json({error:"Módulo no válido"},{status:400});
  if (scouting || productSlug === SCOUTING_SLUG) {
    if (!scouting || !customerEmail) return NextResponse.json({error:"Enlace de scouting no válido"},{status:400});
    try {
      if (!await verifyScoutingPayment(session)) return NextResponse.json({error:"Pago de scouting no verificado"},{status:409});
    } catch (error) {
      console.error("No se pudo verificar el pago de scouting",error);
      return NextResponse.json({error:"No se pudo verificar el pago"},{status:500});
    }
  }

  // Mentorías: el hueco queda definitivamente confirmado solo después de que Stripe confirme el pago.
  if (!scouting && metadata.kind === "mentoria" && metadata.mentoria_reserva_id) {
    const supabase = createAdminClient();
    const { data: booking, error } = await supabase.from("mentoria_reservas")
      .update({ estado: "confirmada", pago_expira_en: null, updated_at: new Date().toISOString() })
      .eq("id", metadata.mentoria_reserva_id)
      .eq("stripe_checkout_session_id", sessionId)
      .eq("estado", "pendiente_pago")
      .select("email, nombre")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "No se ha podido confirmar la mentoría." }, { status: 500 });
    if (booking && session.livemode) {
      await reportClientToHub({
        email: booking.email,
        firstName: booking.nombre,
        stripeSessionId: sessionId,
        productSlug: metadata.mentoria_service_slug ?? null,
        amountMinor: session.amount_total,
        currency: session.currency,
        attribution: metadata,
      }).catch((hubError) => console.error("Error registrando mentoría en el Hub", hubError));
    }
    return NextResponse.json({ ok: true });
  }

  if (!customerEmail || (!productSlug && !moduloId)) {
    return NextResponse.json({ error: "Missing data" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Tanto la creación del checkout como el webhook confrontan el precio con el catálogo del servidor.
  let curso: {id:number;titulo:string;stripe_price_id:string|null} | null = null;
  let expectedPrice: string | null = null;
  if (moduloId) {
    const {data,error} = await supabase.from("modulos").select("curso_id,stripe_price_id").eq("id", moduloId).maybeSingle();
    if (error) return NextResponse.json({error:"No se pudo validar el módulo"},{status:500});
    if (!data || data.curso_id === SCOUTING_ID) return NextResponse.json({error:"Módulo no válido"},{status:400});
    expectedPrice = data.stripe_price_id;
  } else {
    const {data,error} = await supabase.from("cursos").select("id,titulo,stripe_price_id").eq("slug",productSlug).maybeSingle();
    if (error) return NextResponse.json({error:"No se pudo validar el curso"},{status:500});
    if (!data || (data.id === SCOUTING_ID) !== scouting) return NextResponse.json({error:"Curso no válido"},{status:400});
    curso = data;
    expectedPrice = data.stripe_price_id;
  }
  if (!scouting) {
    try {
      const items = await getStripe().checkout.sessions.listLineItems(sessionId, {limit:2});
      const item = items.data[0];
      if (!expectedPrice || isScoutingPrice(expectedPrice) || items.has_more || items.data.length !== 1 ||
          item.quantity !== 1 || item.price?.id !== expectedPrice)
        return NextResponse.json({error:"Precio de catálogo incorrecto"},{status:409});
    } catch { return NextResponse.json({error:"No se pudo comprobar el precio"},{status:503}); }
  }
  if(!scouting&&metadata.course_seat){
    const seat=await supabase.from("course_seats").update({paid_at:new Date().toISOString()})
      .eq("reservation",metadata.course_seat).eq("slug",productSlug).eq("session_id",sessionId).select("reservation").single();
    if(seat.error||!seat.data)return NextResponse.json({error:"Reserva no verificada"},{status:409});
  }
  let giftAttribution:Record<string,string>={};
  if(gift){
    if(!curso||curso.id!==SCOUTING_ID||!giftHash)return NextResponse.json({error:"Curso de regalo no válido"},{status:409});
    // A replay must not recreate a deleted buyer account or allocate a second gift
    // after recipient account deletion cascades the enrolment row.
    const {data:erased,error:erasedError}=await supabase.from("gift_erased_sessions").select("session_id").eq("session_id",sessionId).maybeSingle();
    if(erasedError)return NextResponse.json({error:"No se pudo verificar el registro de regalo"},{status:503});
    if(erased)return NextResponse.json({ok:true,erased:true});
    const {data:intent,error:intentError}=await supabase.from("gift_checkout_intents").select("attribution").eq("token_hash",giftHash).maybeSingle();
    if(intentError||!intent)return NextResponse.json({error:"No se pudo verificar la intención de regalo"},{status:503});
    // Only the validated public attribution fields, no recipient or token data.
    for(const k of ["utm_source","utm_medium","utm_campaign","utm_content"])if(typeof intent.attribution?.[k]==="string")giftAttribution[k]=intent.attribution[k];
    const {data:known,error:knownError}=await supabase.from("compras").select("id,curso_id").eq("stripe_session_id",sessionId).maybeSingle();
    if(knownError)return NextResponse.json({error:"No se pudo verificar el registro de regalo"},{status:503});
    if(known){
      const {data:existing,error:existingError}=await supabase.from("course_gifts").select("state,intent_hash").eq("compra_id",known.id).maybeSingle();
      if(existingError)return NextResponse.json({error:"No se pudo verificar el registro de regalo"},{status:503});
      if(!existing||known.curso_id!==SCOUTING_ID||existing.intent_hash!==giftHash)return NextResponse.json({error:"Compra de regalo en conflicto"},{status:409});
      if(session.livemode&&existing.state!=="revoked")await reportGrowthConversion({...session,metadata:{slug:SCOUTING_SLUG,...giftAttribution}}).catch(()=>console.error("Error atribuyendo regalo"));
      return NextResponse.json({ok:true,replayed:true});
    }
  }
  const [nombre = "", ...apellidoParts] = customerName.trim().split(" ");
  const apellido = apellidoParts.join(" ");

  // Buscar o crear usuario
  let userId: string;
  let usuarioNuevo = false;
  let creadoAhora = false;
  const existingUser = await findAuthUserByEmail(supabase, customerEmail);

  if (existingUser) {
    userId = existingUser.id;
    usuarioNuevo = existingUser.app_metadata?.created_by_checkout === sessionId;
  } else {
    const tempPassword = crypto.randomBytes(16).toString("hex");
    const { data: newUser, error } = await supabase.auth.admin.createUser({
      email: customerEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { nombre, apellido },
      app_metadata: { created_by_checkout: sessionId },
    });
    if (error || !newUser.user) {
      return NextResponse.json({ error: "Error creando usuario" }, { status: 500 });
    }
    userId = newUser.user.id;
    usuarioNuevo = true;
    creadoAhora = true;
  }

  // El trigger de usuarios puede omitir el perfil si falla. Garantiza su existencia sin sobreescribir los datos del usuario existente.
  const {error:perfilError} = await supabase.from("usuarios").upsert({id:userId, nombre, apellido, email:customerEmail, updated_at:new Date().toISOString()}, {onConflict:"id",ignoreDuplicates:true});
  if (perfilError) return NextResponse.json({error:"Error registrando usuario"},{status:503});

  if(gift){
    if(!curso||curso.id!==SCOUTING_ID||!giftHash)return NextResponse.json({error:"Curso de regalo no válido"},{status:409});
    const {data:registered,error}=await supabase.rpc("register_paid_gift",{
      p_session_id:sessionId,p_buyer_id:userId,p_course_id:curso.id,p_intent_hash:giftHash,
    });
    if(error)return NextResponse.json({error:"No se pudo registrar la compra de regalo"},{status:503});
    if(!registered){
      const {data:deleted}=await supabase.from("gift_erased_sessions").select("session_id").eq("session_id",sessionId).maybeSingle();
      if(deleted)return NextResponse.json({ok:true,erased:true});
      return NextResponse.json({error:"No se pudo registrar la compra de regalo"},{status:503});
    }
    const {data:giftRecord,error:giftError}=await supabase.from("course_gifts").select("state").eq("id",registered).maybeSingle();
    if(giftError||!giftRecord)return NextResponse.json({error:"Registro de regalo pendiente"},{status:503});
    const giftMetadata={slug:SCOUTING_SLUG,...giftAttribution};
    if(session.livemode&&giftRecord.state!=="revoked")await reportGrowthConversion({...session,metadata:giftMetadata}).catch(()=>console.error("Error atribuyendo regalo"));
    // The usual course welcome must NOT go to the buyer. Stripe receipt and normal account recovery
    // are available; /gracias leads to the buyer's private gifts area.
    return NextResponse.json({ok:true});
  }

  // Origen: compra hecha desde la página de una entidad. Si falla (por ejemplo, la migración aún no está aplicada)
  // no se rechaza el webhook: la compra y el acceso siguen su curso.
  const entidad = buscarEntidad(metadata.entidad);
  if (entidad) {
    const { error: entidadError } = await supabase.from("usuario_entidad").upsert(
      { user_id: userId, entidad: entidad.slug, origen: "compra", aviso_pago_en: new Date().toISOString(), stripe_session_id: sessionId },
      { onConflict: "user_id,entidad" }
    );
    if (entidadError) console.error("No se pudo anotar la entidad de origen", entidad.slug, entidadError.message);
  }

  // Módulo individual: conserva su circuito técnico, tras registrar primero el acceso.
  if (moduloId) {
    const {error} = await supabase.from("accesos_modulo").upsert(
      { user_id: userId, modulo_id: moduloId },
      { onConflict: "user_id,modulo_id" }
    );
    if (error) return NextResponse.json({error:"No se pudo registrar el acceso"},{status:503});
    if (creadoAhora && session.livemode) await sendAccessEmail(supabase, customerEmail, nombre, {idempotencyKey:"acceso-"+sessionId}).catch(()=>console.error("Error en acceso de módulo"));
    return NextResponse.json({ok:true});
  }
  if (!curso || !productSlug) return NextResponse.json({error:"Curso no encontrado"},{status:404});
  const attribution = {utm_source:metadata.utm_source,utm_medium:metadata.utm_medium,utm_campaign:metadata.utm_campaign,utm_content:metadata.utm_content};
  // El outbox solo contiene el mínimo dato de contacto y compra necesario; nunca tokens ni dirección fiscal.
  const payload = {
    email:customerEmail,firstName:nombre,lastName:apellido,stripeSessionId:sessionId,productSlug,
    amountMinor:session.amount_total,currency:session.currency,attribution,
    confirmedCourse:{title:curso.titulo,livemode:session.livemode},
  };
  const {data:hasOutbox,error:compraError} = await supabase.rpc("register_paid_course", {
    p_session_id:sessionId,p_user_id:userId,p_course_id:curso.id,p_event:session.livemode ? payload : null,p_new_account:usuarioNuevo,
  });
  if (compraError) return NextResponse.json({error:"No se pudo registrar la compra"},{status:503});
  if (session.livemode) await reportGrowthConversion({...session,metadata}).catch(()=>console.error("Error atribuyendo compra"));
  if (hasOutbox && !await dispatchCoursePurchase(supabase,sessionId))
    return NextResponse.json({error:"Compra registrada; comunicación pendiente"},{status:503});
  return NextResponse.json({ok:true});
}
