import { createAdminClient } from "@/lib/supabase-admin";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { SCOUTING_ID, SCOUTING_SLUG, LIMITED_KIND, verifyPaidReservation, expireReservation } from "@/lib/scouting-capacity";
import crypto from "crypto";
import { reportClientToHub } from "@/lib/hub-client-event";
import { sendAccessEmail } from "@/lib/access-email";
import { sendEmail } from "@/lib/send-email";
import { correoCoach, parrafo, boton, esc } from "@/lib/email-shell";
import { findAuthUserByEmail } from "@/lib/find-auth-user";
import { buscarEntidad } from "@/lib/entidad-origen";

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
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...base, event_type, dedupe_key: `stripe:${session.id}:${event_type}` }) });
    if (!response.ok) console.error("No se pudo atribuir conversión en Hub", await response.text());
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

  if(event.type==="checkout.session.expired") {
    const expired=event.data.object as Stripe.Checkout.Session;
    if(expired.metadata?.kind===LIMITED_KIND) {
      try { await expireReservation(expired); } catch(e) {console.error("Error liberando plaza",e);return NextResponse.json({error:"No se pudo liberar la plaza."},{status:500});}
    }
    return NextResponse.json({ok:true});
  }
  if (event.type !== "checkout.session.completed") {
    return NextResponse.json({ ok: true });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const sessionId = session.id;
  const customerEmail = session.customer_details?.email ?? session.customer_email ?? null;
  const customerName = session.customer_details?.name ?? "";
  const metadata = session.metadata ?? {};
  const productSlug = metadata.slug ?? null;
  const moduloId = metadata.modulo_id ? parseInt(metadata.modulo_id) : null;
  const limited=metadata.kind===LIMITED_KIND;
  if(limited || productSlug===SCOUTING_SLUG) {
    if(!limited || moduloId || !customerEmail) return NextResponse.json({error:"Reserva de scouting requerida"},{status:400});
    try { if(!await verifyPaidReservation(session)) return NextResponse.json({error:"Pago o reserva de scouting no válidos"},{status:409}); }
    catch(e){console.error("Error confirmando plaza de scouting",e);return NextResponse.json({error:"No se pudo confirmar la plaza"},{status:500});}
  }

  // Mentorías: el hueco queda definitivamente confirmado solo después de que Stripe confirme el pago.
  if (metadata.kind === "mentoria" && metadata.mentoria_reserva_id) {
    const supabase = createAdminClient();
    const { data: booking, error } = await supabase.from("mentoria_reservas")
      .update({ estado: "confirmada", pago_expira_en: null, updated_at: new Date().toISOString() })
      .eq("id", metadata.mentoria_reserva_id)
      .eq("estado", "pendiente_pago")
      .select("email, nombre")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "No se ha podido confirmar la mentoría." }, { status: 500 });
    if (booking) {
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
  // Defence in depth: no protected course/module access through legacy metadata, even if a slug has changed.
  if(!limited && productSlug) {const {data,error}=await supabase.from("cursos").select("id").eq("slug",productSlug).maybeSingle();if(error)return NextResponse.json({error:"No se pudo validar el curso"},{status:500});if(data?.id===SCOUTING_ID)return NextResponse.json({error:"Reserva de scouting requerida"},{status:400});}
  if(moduloId){const {data,error}=await supabase.from("modulos").select("curso_id").eq("id",moduloId).maybeSingle();if(error)return NextResponse.json({error:"No se pudo validar el módulo"},{status:500});if(data?.curso_id===SCOUTING_ID)return NextResponse.json({error:"Módulo no disponible por separado"},{status:400});}

  const [nombre = "", ...apellidoParts] = customerName.trim().split(" ");
  const apellido = apellidoParts.join(" ");

  // Buscar o crear usuario
  let userId: string;
  let usuarioNuevo = false;
  const existingUser = await findAuthUserByEmail(supabase, customerEmail);

  if (existingUser) {
    userId = existingUser.id;
  } else {
    const tempPassword = crypto.randomBytes(16).toString("hex");
    const { data: newUser, error } = await supabase.auth.admin.createUser({
      email: customerEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { nombre, apellido },
    });
    if (error || !newUser.user) {
      return NextResponse.json({ error: "Error creando usuario" }, { status: 500 });
    }
    userId = newUser.user.id;
    usuarioNuevo = true;
  }

  // Cuenta nueva: enviar el email para crear la contraseña y entrar. Si el envío falla no se rechaza
  // el webhook (Stripe lo reintentaría y se duplicaría la compra); queda en el log y se puede reenviar
  // desde el panel de admin. El fallo queda anotado en la tabla email_envios.
  if (usuarioNuevo && !limited) {
    await sendAccessEmail(supabase, customerEmail, nombre, { idempotencyKey: `acceso-${sessionId}` }).catch((error) =>
      console.error("No se pudo enviar el email de acceso", customerEmail, error)
    );
  }

  if (nombre) {
    await supabase.from("usuarios")
      .upsert({ id: userId, nombre, apellido, updated_at: new Date().toISOString() })
      .eq("id", userId);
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

  // Módulo individual
  if (moduloId) {
    await supabase.from("accesos_modulo").upsert(
      { user_id: userId, modulo_id: moduloId },
      { onConflict: "user_id,modulo_id" }
    );
    return NextResponse.json({ ok: true });
  }

  // Curso completo
  const { data: curso } = await supabase
    .from("cursos")
    .select("id")
    .eq("slug", productSlug)
    .single();

  if (!curso) {
    return NextResponse.json({ error: "Curso no encontrado" }, { status: 404 });
  }

  const {data: compraNueva,error: compraError}=await supabase.from("compras").upsert(
    { user_id: userId, curso_id: curso.id, stripe_session_id: sessionId },
    { onConflict: "stripe_session_id", ...(limited?{ignoreDuplicates:true}:{}) }
  ).select("id");

  if(compraError) {console.error("Error guardando compra",compraError);return NextResponse.json({error:"No se pudo registrar la compra"},{status:500});}
  if(limited && compraNueva?.length) {
    const title="Tu plaza en Scouting de baloncesto";
    await sendEmail({
      to:customerEmail,toName:nombre||undefined,subject:title,tipo:"acceso_compra",idempotencyKey:"scouting-acceso-"+sessionId,
      html:correoCoach({title,motivo:"Recibes este mensaje porque has adquirido una plaza en el curso.",
        bodyHtml:parrafo("Hola <strong>"+esc(nombre||"entrenador")+"</strong>,")+
          parrafo("Tu plaza en el curso Scouting de baloncesto: del análisis al plan de partido está confirmada.")+
          parrafo("Entra con el correo utilizado para la compra. Si todavía no tienes contraseña, solicita una desde «¿Olvidaste tu contraseña?».")+
          boton("https://www.jorgelorenzo.coach/login","Acceder al curso")})
    }).catch(e=>console.error("No se pudo enviar confirmación de scouting",e));
  }
  await reportGrowthConversion(session).catch((error) => console.error("Error atribuyendo compra", error));
  // El Hub guarda quién compró y desde qué campaña (sin cambiar su consentimiento de email).
  await reportClientToHub({
    email: customerEmail,
    firstName: nombre,
    lastName: apellido,
    stripeSessionId: sessionId,
    productSlug,
    amountMinor: session.amount_total,
    currency: session.currency,
    attribution: metadata,
  }).catch((error) => console.error("Error registrando al cliente en el Hub", error));

  return NextResponse.json({ ok: true });
}
