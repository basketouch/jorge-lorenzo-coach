import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase-admin";

export const SCOUTING_SLUG = "scouting-del-analisis-al-plan-de-partido";
export const SCOUTING_ID = 6;
export const SCOUTING_PRICES = ["price_1Upl62HNhJoaZt9R5jNhYWcK","price_1Upl71HNhJoaZt9RXBa5Ryic"];
export const LIMITED_KIND = "curso_aforo_v1";
export const stripeClient = () => new Stripe(process.env.STRIPE_SECRET_KEY!);
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Quote = { estado: "cerrado"|"disponible"|"espera"|"agotado"; precio?:number; tramo?:"preventa"|"ordinario"; aforo?:number; pagadas?:number; pendientes?:number };
export type Reservation = { id:string; curso_id:number; precio:number; stripe_price_id:string; estado:string; stripe_session_id:string|null; expira_en:string; creado_en:string; atribucion?:Record<string,string> };

export async function quoteScouting(): Promise<Quote> {
  const {data,error}=await createAdminClient().rpc("curso_cupo_estado",{p_slug:SCOUTING_SLUG});
  if(error) {console.error("Aforo no disponible",error.message); return {estado:"cerrado"};}
  return data as Quote;
}
export async function markReservation(id:string, session:string, state:"pendiente"|"pagada"|"expirada") {
  const {data,error}=await createAdminClient().rpc("curso_cupo_confirmar",{p_id:id,p_session:session,p_estado:state});
  if(error) throw new Error(error.message);
  return data===true;
}
export function matchesReservation(r:Reservation,s:Stripe.Checkout.Session) {
  return r.curso_id===SCOUTING_ID && s.mode==="payment" && s.metadata?.kind===LIMITED_KIND && s.metadata?.slug===SCOUTING_SLUG &&
    s.metadata?.reserva_curso_id===r.id && s.client_reference_id===r.id &&
    (!r.stripe_session_id || r.stripe_session_id===s.id);
}
export async function verifyPaidReservation(s:Stripe.Checkout.Session) {
  const id=s.metadata?.reserva_curso_id;
  if(!id || !UUID_RE.test(id) || s.payment_status!=="paid" || s.status!=="complete") return false;
  const {data,error}=await createAdminClient().from("curso_cupo_reservas").select("*").eq("id",id).maybeSingle();
  if(error) throw new Error(error.message);
  const r=data as Reservation|null;
  if(!r || !matchesReservation(r,s) || s.currency!=="eur" || s.amount_total!==r.precio) return false;
  const items=await stripeClient().checkout.sessions.listLineItems(s.id,{limit:2});
  if(items.has_more || items.data.length!==1 || items.data[0].price?.id!==r.stripe_price_id || items.data[0].quantity!==1) return false;
  return markReservation(r.id,s.id,"pagada");
}
export async function expireReservation(s:Stripe.Checkout.Session) {
  const id=s.metadata?.reserva_curso_id;
  if(!id || !UUID_RE.test(id) || s.status!=="expired" || s.payment_status==="paid") return false;
  const {data,error}=await createAdminClient().from("curso_cupo_reservas").select("*").eq("id",id).maybeSingle();
  if(error) throw new Error(error.message);
  const r=data as Reservation|null;
  if(!r || !matchesReservation(r,s)) return false;
  return markReservation(r.id,s.id,"expirada");
}

// Reconcile terminal sessions if the checkout-expired webhook has not arrived.
// An uncertain API failure with no session ID stays reserved (fail closed), never oversell.
export async function reconcileScouting() {
  const db=createAdminClient();
  const {data,error}=await db.from("curso_cupo_reservas").select("*").eq("curso_id",SCOUTING_ID).eq("estado","pendiente").lt("expira_en",new Date().toISOString()).limit(30);
  if(error) throw new Error(error.message);
  const rows=(data??[]) as Reservation[];
  if(!rows.length) return;
  const stripe=stripeClient();
  for(const row of rows) {
    if(!row.stripe_session_id) {console.error("Reserva sin sesión vinculada; requiere conciliación",row.id); continue;}
    try {const s=await stripe.checkout.sessions.retrieve(row.stripe_session_id);
      if(s.status==="expired") await expireReservation(s);
      // A paid session is confirmed and access granted by the signed webhook. Never release it.
      else if(s.payment_status==="paid") console.error("Pago pendiente de webhook",s.id);
    } catch(e) {console.error("Conciliación de aforo pendiente",row.id,e);}
  }
}
