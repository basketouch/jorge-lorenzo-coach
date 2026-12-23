import Stripe from "stripe";

export const SCOUTING_ID = 6;
export const SCOUTING_SLUG = "scouting-del-analisis-al-plan-de-partido";
const livePrices = ["price_1Upl62HNhJoaZt9R5jNhYWcK", "price_1Upl71HNhJoaZt9RXBa5Ryic"];
export class ScoutingDiagnosticError extends Error {}
const getStripe = () => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new ScoutingDiagnosticError("Falta STRIPE_SECRET_KEY en este entorno de Vercel.");
  if (!/^(sk|rk)_(live|test)_/.test(key)) throw new ScoutingDiagnosticError("STRIPE_SECRET_KEY no tiene el formato esperado de clave secreta o restringida.");
  return new Stripe(key);
};
export function scoutingDiagnostic(error: unknown): string {
  if (error instanceof ScoutingDiagnosticError) return error.message;
  if (error instanceof Stripe.errors.StripeAuthenticationError) return "Stripe rechaza la clave configurada en este entorno.";
  if (error instanceof Stripe.errors.StripePermissionError) return "La clave de Stripe no tiene permisos suficientes para consultar o actualizar los enlaces o las sesiones de Checkout.";
  if (error instanceof Stripe.errors.StripeInvalidRequestError) {
    if (error.code === "resource_missing") return "Stripe no encuentra el enlace o precio en la cuenta y modo de la clave configurada.";
    return "Stripe rechaza un parámetro de la consulta. Revisar la petición en los registros de Vercel.";
  }
  if (error instanceof Stripe.errors.StripeConnectionError) return "No se pudo establecer conexión con Stripe.";
  return "Error inesperado en la consulta. Revisar los registros de Vercel.";
}
const liveLinks = ["plink_1UpmMDHNhJoaZt9R5une2LLB", "plink_1UpmVtHNhJoaZt9RySPGnz4D"];

function tramos() {
  const live = /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? "");
  return [
    { linkId: process.env.SCOUTING_EARLY_LINK_ID || (live ? liveLinks[0] : undefined), priceId: process.env.SCOUTING_EARLY_PRICE_ID || (live ? livePrices[0] : ""), price: 9999, limit: 10 },
    { linkId: process.env.SCOUTING_REGULAR_LINK_ID || (live ? liveLinks[1] : undefined), priceId: process.env.SCOUTING_REGULAR_PRICE_ID || (live ? livePrices[1] : ""), price: 12000, limit: 20 },
  ];
}
export function isScoutingPrice(price: string) {
  return livePrices.includes(price) || tramos().some(t => t.priceId === price);
}
type Tramo = ReturnType<typeof tramos>[number];
type Offer = { estado: "disponible"; precio: number; url: string } | { estado: "cerrado" | "agotado" };
type StripeRestrictions = { restrictions?: { completed_sessions?: { limit?: number } } | null };

function cardOnly(link: Stripe.PaymentLink) { return link.payment_method_types?.length === 1 && link.payment_method_types[0] === "card"; }

async function checkedLink(stripe: Stripe, t: Tramo, requireCard = true) {
  if (!t.linkId || !t.linkId.startsWith("plink_")) throw new ScoutingDiagnosticError("Falta configurar el enlace de pago correspondiente.");
  const link = await stripe.paymentLinks.retrieve(t.linkId);
  const items = await stripe.paymentLinks.listLineItems(t.linkId, { limit: 2 });
  const item = items.data[0];
  const restriction = (link as Stripe.PaymentLink & StripeRestrictions).restrictions?.completed_sessions?.limit;
  const tier = t.limit === 10 ? "Preventa" : "Venta ordinaria";
  const fail = (reason: string): never => { throw new ScoutingDiagnosticError(tier + ": " + reason); };
  if (restriction !== t.limit) fail("el límite recibido de Stripe es " + (restriction === undefined ? "no informado" : String(restriction)) + "; se esperaba " + t.limit + ".");
  if (items.has_more || items.data.length !== 1 || !item || item.quantity !== 1) fail("se esperaba un único artículo con cantidad fija 1.");
  if (item.price?.id !== t.priceId) fail("el identificador del precio no coincide con el configurado.");
  if (item.price?.unit_amount !== t.price || item.price?.currency !== "eur" || item.price?.type !== "one_time") fail("el importe, moneda o tipo de pago no coincide.");
  if (link.allow_promotion_codes) fail("el enlace permite códigos promocionales.");
  if (requireCard && !cardOnly(link)) fail("los métodos de pago no están limitados a tarjeta.");
  if (!link.url.startsWith("https://buy.stripe.com/")) fail("la URL del enlace no pertenece al dominio esperado.");
  return link;
}

async function paidCount(stripe: Stripe, linkId: string) {
  const sessions = await stripe.checkout.sessions.list({ payment_link: linkId, status: "complete", limit: 100 });
  if (sessions.has_more) throw new ScoutingDiagnosticError("Stripe devuelve más sesiones de pago de las esperadas.");
  return sessions.data.filter(s => s.payment_status === "paid").length;
}

// Stripe controla el límite de pagos. La web únicamente muestra el tramo disponible.
// Un enlace pausado a mano antes de completar su cupo NO abre el siguiente tramo.
export async function scoutingOffer(): Promise<Offer> {
  const [early, regular] = tramos();
  // El operador solo habilita esta variable tras activar y probar la bienvenida en Hub.
  if (process.env.SCOUTING_HUB_WELCOME_READY !== "1") return { estado: "cerrado" };
  if (!process.env.STRIPE_SECRET_KEY || !early.linkId || !regular.linkId || early.linkId === regular.linkId) return { estado: "cerrado" };
  try {
    const stripe = getStripe();
    const [a,b] = await Promise.all([checkedLink(stripe,early), checkedLink(stripe,regular)]);
    if (a.active) return { estado: "disponible", precio: early.price, url: a.url };
    if (await paidCount(stripe,a.id) < early.limit) return { estado: "cerrado" };
    if (b.active) return { estado: "disponible", precio: regular.price, url: b.url };
    return { estado: await paidCount(stripe,b.id) >= regular.limit ? "agotado" : "cerrado" };
  } catch (error) {
    console.error("No se pudo verificar disponibilidad de scouting", error);
    return { estado: "cerrado" };
  }
}

export function scoutingSession(session: Stripe.Checkout.Session) {
  const id = typeof session.payment_link === "string" ? session.payment_link : session.payment_link?.id;
  return id ? tramos().find(t => t.linkId === id) : undefined;
}

// La pertenencia al enlace configurado y el pago completo se verifican en servidor.
export async function verifyScoutingPayment(session: Stripe.Checkout.Session) {
  const t = scoutingSession(session);
  if (!t || session.mode !== "payment" || session.status !== "complete" || session.payment_status !== "paid" ||
      session.amount_total !== t.price || session.currency !== "eur") return false;
  const items = await getStripe().checkout.sessions.listLineItems(session.id, { limit: 2 });
  return !items.has_more && items.data.length === 1 && items.data[0].quantity === 1 &&
    items.data[0].price?.id === t.priceId;
}

// Herramienta privada del curso: consulta sin modificar Stripe; no devuelve claves ni datos personales.
export async function inspectScoutingLinks() {
  const stripe = getStripe();
  const configured = tramos();
  if (!configured[0].linkId || !configured[1].linkId || configured[0].linkId === configured[1].linkId) throw new ScoutingDiagnosticError(/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "") ? "Este entorno utiliza Stripe en modo prueba, pero no tiene configurados los identificadores de los dos enlaces y precios de prueba." : "Faltan los identificadores de dos enlaces distintos en la configuración.");
  return Promise.all(configured.map(async t => {
    const link = await checkedLink(stripe,t,false);
    return {
      id: link.id, price:t.price, limit:t.limit, active:link.active, live:link.livemode,
      methods:link.payment_method_types?.join(", ") || "Configuración dinámica",
      cardOnly:cardOnly(link), paid:await paidCount(stripe,link.id),
      invoice:link.invoice_creation?.enabled === true,
      billing:link.billing_address_collection,
      redirect:link.after_completion?.type === "redirect" ? link.after_completion.redirect?.url : null,
    };
  }));
}

// Invocada únicamente por una acción autenticada de administrador, con el curso aún en borrador.
// Verificar ambos enlaces antes de tocar nada y preservar activo, precio, aforo y facturación.
export async function configureScoutingCardOnly() {
  const stripe = getStripe();
  const configured = tramos();
  if (!configured[0].linkId || !configured[1].linkId || configured[0].linkId === configured[1].linkId) throw new ScoutingDiagnosticError(/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "") ? "Este entorno utiliza Stripe en modo prueba, pero no tiene configurados los identificadores de los dos enlaces y precios de prueba." : "Faltan los identificadores de dos enlaces distintos en la configuración.");
  const links = await Promise.all(configured.map(t=>checkedLink(stripe,t,false)));
  for (const link of links) {
    if (await paidCount(stripe,link.id) !== 0) throw new ScoutingDiagnosticError("Ya hay compras: revisar manualmente antes de cambiar medios de pago.");
  }
  for (const link of links) {
    if (!cardOnly(link)) await stripe.paymentLinks.update(link.id,{payment_method_types:["card"]});
  }
  await Promise.all(configured.map(t=>checkedLink(stripe,t,true)));
}
