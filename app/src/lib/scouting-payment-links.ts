import Stripe from "stripe";
import {decemberStock,decemberCheckout,confirmDecember,deadline} from "./scouting-december";
import {allocation,expandLink,seatCounts} from "./course-capacity";
import {createAdminClient} from "@/lib/supabase-admin";
import {inventory,privateCheckout,confirmPrivateSeat} from "./scouting-private";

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
type Offer = { estado: "disponible"; precio: number; url: string; remaining?:number } | { estado: "cerrado" | "agotado" };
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
  if (restriction !== t.limit && !(t.limit===20&&restriction&&restriction>20&&restriction<=30)) fail("el límite recibido de Stripe es " + (restriction === undefined ? "no informado" : String(restriction)) + "; se esperaba " + t.limit + ".");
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

// One-time retirement is restricted to the known live link while the course is still hidden.
export async function protectScouting(){
  const stripe=getStripe(),[early]=tramos();
  const link=await checkedLink(stripe,early);
  if(!link.livemode||link.id!==liveLinks[0]||early.priceId!==livePrices[0])throw Error("Enlace inesperado");
  if(await paidCount(stripe,link.id))throw Error("Revisar pagos anteriores");
  const db=createAdminClient();
  const {data:plan}=await db.from("course_openings").select("phase").eq("slug",SCOUTING_SLUG).single().throwOnError();
  if(plan?.phase==="waiting"&&process.env.VERCEL_ENV==="production"){
    const {data:c}=await db.from("cursos").select("activo,en_venta").eq("id",SCOUTING_ID).single().throwOnError();
    if(c&&!c.activo&&!c.en_venta){
      if(link.active)await stripe.paymentLinks.update(link.id,{active:false});
      for await(const session of stripe.checkout.sessions.list({payment_link:link.id,status:"open",limit:100})){
        await stripe.checkout.sessions.expire(session.id);
      }
    }
  }
  const check=await stripe.paymentLinks.retrieve(link.id);
  const open=await stripe.checkout.sessions.list({payment_link:link.id,status:"open",limit:1});
  if(check.active||open.data.length||await paidCount(stripe,link.id))throw Error("Enlace anterior sin cerrar");
  const price=await stripe.prices.retrieve(early.priceId,{expand:["product"]});
  if(!price.active||price.unit_amount!==9999||price.currency!=="eur"||typeof price.product==="string"||
      price.product.deleted||!price.product.active)throw Error("Precio privado inactivo");
  await inventory(stripe);
  const {data:snapshot}=await db.rpc("scouting_capacity_snapshot").throwOnError();
  if(snapshot.capacity!==30||snapshot.priority!==10||snapshot.amount!==12000)throw Error("Aforo incorrecto");
  const result=allocation(snapshot);
  const regular=await checkedLink(stripe,tramos()[1]);
  if(!snapshot.general)return {...result,used:snapshot.used,discounted:0};
  const counts=await seatCounts(stripe,SCOUTING_SLUG);
  const stock=decemberStock(snapshot.used,counts.total);
  const {count:pending}=await db.from("course_seats").select("reservation",{count:"exact",head:true})
    .eq("slug",SCOUTING_SLUG).is("paid_at",null).throwOnError();
  if(process.env.VERCEL_ENV==="production"&&regular.id===liveLinks[1]&&regular.livemode){
    const current=regular.restrictions?.completed_sessions;
    if(!current||current.count>stock.regular)throw Error("Cupo general incorrecto");
    if(current.limit>stock.regular){
      if(stock.regular!==20||Date.now()>=deadline)throw Error("Revisar el límite de Stripe");
      await stripe.paymentLinks.update(regular.id,{restrictions:{completed_sessions:{limit:20}}});
    }else await expandLink(stripe,regular,stock.regular);
  }
  return {...result,used:snapshot.used,limit:stock.regular,discounted:stock.discounted,
    held:snapshot.held+(pending??0),paid:result.paid+counts.total-(pending??0)};

}

export async function scoutingOffer(priority=false,invitation?:string):Promise<Offer>{
  if(process.env.SCOUTING_HUB_WELCOME_READY!=="1")return {estado:"cerrado"};
  const stripe=getStripe(),[early,regular]=tramos();
  try{
    if(priority){
      const link=await checkedLink(stripe,early);
      if(link.active)return {estado:"cerrado"};
      const rows=await inventory(stripe);
      const own=rows.find(row=>row.invitation===invitation);
      if(own?.paid_at||(!own&&rows.length>=10))return {estado:"agotado"};
      return {estado:"disponible",precio:early.price,url:""};
    }
    const link=await checkedLink(stripe,regular);
    if(Date.now()<deadline){
      const privateRows=await inventory(stripe);
      const counts=await seatCounts(stripe,SCOUTING_SLUG);
      const stock=decemberStock(privateRows.length,counts.total);
      if(stock.discounted){
        if(link.restrictions?.completed_sessions.limit!==20)return {estado:"cerrado"};
        return {estado:"disponible",precio:early.price,url:"",remaining:stock.discounted};
      }
    }
    if(link.active)return {estado:"disponible",precio:regular.price,url:link.url};
    return {estado:await paidCount(stripe,link.id)>=(link.restrictions?.completed_sessions.limit??regular.limit)?"agotado":"cerrado"};
  }catch{return {estado:"cerrado"}}
}
export function checkoutDecember(ref?:string){
  return decemberCheckout(getStripe(),tramos()[0].priceId,SCOUTING_SLUG,ref);
}
export function checkoutForInvite(token:string,ref?:string){
  return privateCheckout(getStripe(),token,tramos()[0].priceId,SCOUTING_SLUG,ref);
}
export function scoutingSession(session:Stripe.Checkout.Session){
  const id=typeof session.payment_link==="string"?session.payment_link:session.payment_link?.id;
  const [early,regular]=tramos();
  if(id)return id===regular.linkId?regular:undefined;
  return (session.metadata?.scouting_reservation||session.metadata?.scouting_december)&&session.metadata.slug===SCOUTING_SLUG?early:undefined;
}
export async function verifyScoutingPayment(session:Stripe.Checkout.Session){
  const t=scoutingSession(session);
  if(!t||session.mode!=="payment"||session.status!=="complete"||session.payment_status!=="paid"||
      session.amount_total!==t.price||session.currency!=="eur")return false;
  const items=await getStripe().checkout.sessions.listLineItems(session.id,{limit:2});
  if(items.has_more||items.data.length!==1||items.data[0].quantity!==1||items.data[0].price?.id!==t.priceId)return false;
  if(t.limit===10&&session.metadata?.scouting_december)return confirmDecember(session,SCOUTING_SLUG);
  return t.limit===10?confirmPrivateSeat(session):true;
}

// Herramienta privada del curso: consulta sin modificar Stripe; no devuelve claves ni datos personales.
export async function inspectScoutingLinks() {
  const stripe = getStripe();
  const configured = tramos();
  if (!configured[0].linkId || !configured[1].linkId || configured[0].linkId === configured[1].linkId) throw new ScoutingDiagnosticError(/^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY ?? "") ? "Este entorno utiliza Stripe en modo prueba, pero no tiene configurados los identificadores de los dos enlaces y precios de prueba." : "Faltan los identificadores de dos enlaces distintos en la configuración.");
  return Promise.all(configured.map(async t => {
    const link = await checkedLink(stripe,t,false);
    return {
      id: link.id, price:t.price, limit:link.restrictions?.completed_sessions.limit??t.limit, active:link.active, live:link.livemode,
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
