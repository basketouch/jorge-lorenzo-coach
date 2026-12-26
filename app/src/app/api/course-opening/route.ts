import Stripe from "stripe";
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
      links[0].paid=reserved;
      if(links.some(l=>!l.live||!l.cardOnly||l.paid>l.limit||(l.limit===20&&!l.active&&l.paid<l.limit)))return fail("Revisa cupos y enlaces de Stripe");
      const offer=await scoutingOffer(priority);
      if(offer.estado!=="disponible")return fail("Venta no disponible. Revisa bienvenida, Stripe y plazas.");
      if(priority&&offer.precio!==9999)return fail("Agotadas las plazas anticipadas");
      const tier=links.find(l=>l.price===offer.precio);
      if(!tier||(tier.limit===20&&!tier.active)||tier.paid>=tier.limit)return fail("Sin plazas disponibles");
      return Response.json({ok:true,report:"Preventa privada · enlace anterior desactivado y sin sesiones abiertas · "+links.map(l=>(l.limit-l.paid)+"/"+l.limit+" plazas a "+(l.price/100).toFixed(2)+" €").join(" · ")});
    }
    if(!c.stripe_price_id||isScoutingPrice(c.stripe_price_id)||c.skool_url)return fail("Revisa la configuración de venta directa con Stripe");
    const price=await new Stripe(process.env.STRIPE_SECRET_KEY!).prices.retrieve(c.stripe_price_id,{expand:["product"]});
    if(!price.livemode||!price.active||price.currency!=="eur"||price.type!=="one_time"||!price.unit_amount||
      price.unit_amount!==(c.web_precio??c.precio)||typeof price.product==="string"||price.product.deleted||!price.product.active)return fail("Importe o producto de Stripe incorrecto");
    return Response.json({ok:true,report:(price.unit_amount/100).toFixed(2)+" € · venta directa sin cupo configurado"});
  }catch{return fail("Error al consultar precios y plazas en Stripe")}
}
