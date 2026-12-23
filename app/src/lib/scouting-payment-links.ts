import Stripe from "stripe";

export const SCOUTING_ID = 6;
export const SCOUTING_SLUG = "scouting-del-analisis-al-plan-de-partido";
const livePrices = ["price_1Upl62HNhJoaZt9R5jNhYWcK", "price_1Upl71HNhJoaZt9RXBa5Ryic"];
const getStripe = () => new Stripe(process.env.STRIPE_SECRET_KEY!);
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
  if (!t.linkId || !t.linkId.startsWith("plink_")) throw Error("Falta configurar enlace de scouting");
  const link = await stripe.paymentLinks.retrieve(t.linkId);
  const items = await stripe.paymentLinks.listLineItems(t.linkId, { limit: 2 });
  const item = items.data[0];
  const restriction = (link as Stripe.PaymentLink & StripeRestrictions).restrictions?.completed_sessions?.limit;
  if (restriction !== t.limit || items.has_more || items.data.length !== 1 || item.quantity !== 1 ||
      item.price?.id !== t.priceId || item.price.unit_amount !== t.price || item.price.currency !== "eur" ||
      item.price.type !== "one_time" || (link.allow_promotion_codes ?? false) ||
      (requireCard && !cardOnly(link)) ||
      !link.url.startsWith("https://buy.stripe.com/")) throw Error("Configuración del enlace de scouting incorrecta");
  return link;
}

async function paidCount(stripe: Stripe, linkId: string) {
  const sessions = await stripe.checkout.sessions.list({ payment_link: linkId, status: "complete", limit: 100 });
  if (sessions.has_more) throw Error("Número inesperado de sesiones de scouting");
  return sessions.data.filter(s => s.payment_status === "paid").length;
}

// Stripe controla el límite de pagos. La web únicamente muestra el tramo disponible.
// Un enlace pausado a mano antes de completar su cupo NO abre el siguiente tramo.
export async function scoutingOffer(): Promise<Offer> {
  const [early, regular] = tramos();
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
  if (!configured[0].linkId || !configured[1].linkId || configured[0].linkId === configured[1].linkId) throw Error("Faltan enlaces diferentes");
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
  if (!configured[0].linkId || !configured[1].linkId || configured[0].linkId === configured[1].linkId) throw Error("Faltan enlaces diferentes");
  const links = await Promise.all(configured.map(t=>checkedLink(stripe,t,false)));
  for (const link of links) {
    if (await paidCount(stripe,link.id) !== 0) throw Error("Ya hay compras: revisar manualmente");
  }
  for (const link of links) {
    if (!cardOnly(link)) await stripe.paymentLinks.update(link.id,{payment_method_types:["card"]});
  }
  await Promise.all(configured.map(t=>checkedLink(stripe,t,true)));
}
