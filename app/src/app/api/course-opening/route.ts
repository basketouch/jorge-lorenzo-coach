import {limitedMethods,dynamicKlarna} from "@/lib/course-payment-methods";
import Stripe from "stripe";
import {seatCounts} from "@/lib/course-capacity";
import {createAdminClient} from "@/lib/supabase-admin";
import {protectScouting,inspectScoutingLinks,scoutingOffer,SCOUTING_SLUG,isScoutingPrice} from "@/lib/scouting-payment-links";
export const maxDuration=60;
export async function POST(request:Request){
  const secret=process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET?.trim();
  if(!secret||request.headers.get("authorization")!=="Bearer "+secret)return new Response(null,{status:403});
  const {slug,priority}=await request.json();
  const fail=(reason:string)=>Response.json({ok:false,reason});
  try{
    const {data:c}=await createAdminClient().from("cursos").select("id,slug,fecha_cierre,precio,web_precio,stripe_price_id,skool_url").eq("slug",slug).single();
    if(!c||c.fecha_cierre&&Date.parse(c.fecha_cierre)<=Date.now())return fail("Curso cerrado o inexistente");
    if(slug===SCOUTING_SLUG){
      const reserved=await protectScouting();
      const links=await inspectScoutingLinks();
      if(links[0].active||links[0].paid)return fail("Revisa el enlace antiguo de preventa");
      if(links[1].limit!==reserved.limit)return fail("Revisa el aforo general de Stripe");
      links[0].paid=reserved.used;
      if(links.some(l=>!l.live||(!l.cardOnly&&!l.klarna)||l.paid>l.limit||(l.price===12000&&!l.active&&l.paid<l.limit)))return fail("Revisa cupos y enlaces de Stripe");
      const offer=await scoutingOffer(priority);
      if(offer.estado!=="disponible")return fail("Venta no disponible. Revisa bienvenida, Stripe y plazas.");
      if(priority&&offer.precio!==9999)return fail("Agotadas las plazas anticipadas");
      const available=offer.precio===9999?(priority?10-reserved.used:offer.remaining):links[1].limit-links[1].paid;
      if(!available||available<1)return fail("Sin plazas disponibles");
      const report=offer.precio===9999
        ? available+" de las 10 primeras plazas a 99,99 € · hasta el 31 de diciembre a las 23:59 de Madrid · después 120 €"
        : available+" plazas disponibles a 120 €";
      return Response.json({ok:true,amount:offer.precio,klarna:offer.klarna,available,report,pending:!priority&&reserved.held>0});
    }
    if(!c.stripe_price_id||isScoutingPrice(c.stripe_price_id)||c.skool_url)return fail("Revisa la configuración de venta directa con Stripe");
    const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!);
    const price=await stripe.prices.retrieve(c.stripe_price_id,{expand:["product"]});
    if(!price.livemode||!price.active||price.currency!=="eur"||price.type!=="one_time"||!price.unit_amount||
      price.unit_amount!==(c.web_precio??c.precio)||typeof price.product==="string"||price.product.deleted||!price.product.active)return fail("Importe o producto de Stripe incorrecto");
    const {data:plan}=await createAdminClient().from("course_openings").select("capacity,priority_capacity,general_cents").eq("slug",slug).single().throwOnError();
    if(plan?.capacity){
      if(price.unit_amount!==plan.general_cents)return fail("El precio general no coincide con Stripe");
      const counts=await seatCounts(new Stripe(process.env.STRIPE_SECRET_KEY!),slug);
      const available=(priority?plan.priority_capacity:plan.capacity)-counts.total;
      if(available<=0)return fail("Sin plazas disponibles");
      return Response.json({ok:true,amount:price.unit_amount,klarna:limitedMethods(price).includes("klarna"),available,pending:!priority&&counts.held>0,report:available+" disponibles a "+(price.unit_amount/100).toFixed(2)+" € · Aforo "+plan.capacity+
        (priority?" · Cupo anticipado "+plan.priority_capacity:" · "+(plan.priority_capacity-counts.early)+" incorporadas · "+counts.held+" reservas anticipadas")});
    }
    return Response.json({ok:true,amount:price.unit_amount,klarna:await dynamicKlarna(stripe),available:null,report:(price.unit_amount/100).toFixed(2)+" € · venta directa sin cupo configurado"});
  }catch{return fail("Error al consultar precios y plazas en Stripe")}
}
