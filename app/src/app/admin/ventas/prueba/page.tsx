import { notFound } from "next/navigation";
import Stripe from "stripe";
import { requireAdmin } from "@/lib/admin-guard";
import { openingAccess } from "@/lib/course-opening";
import { dynamicKlarna, limitedMethods } from "@/lib/course-payment-methods";
import { SCOUTING_ID, SCOUTING_SLUG, scoutingOffer } from "@/lib/scouting-payment-links";

export const dynamic = "force-dynamic";

// Query the current offer only. Never return a live Payment Link or allocate a seat.
export default async function CheckoutPreview({searchParams}:{searchParams:Promise<{curso?:string}>}) {
  const {admin}=await requireAdmin();
  const id=Number((await searchParams).curso);
  if(!Number.isSafeInteger(id)||id<1)notFound();
  const {data:c,error}=await admin.from("cursos")
    .select("titulo,slug,stripe_price_id,activo,en_venta,fecha_apertura,fecha_cierre")
    .eq("id",id).maybeSingle();
  if(error)throw new Error("No se pudo consultar el curso");
  if(!c)notFound();

  async function readOffer(course:NonNullable<typeof c>) {
    const access=await openingAccess(course.slug);
    if(!access.allowed) return {message:"Acceso restringido. Comprueba la invitación."};
    if(!course.activo || !(course.en_venta || (course.fecha_apertura && Date.parse(course.fecha_apertura)<=new Date().getTime())) ||
        (course.fecha_cierre && Date.parse(course.fecha_cierre)<=new Date().getTime())) return {message:"Inscripción cerrada."};
    if(id===SCOUTING_ID && course.slug===SCOUTING_SLUG){
      const offer=await scoutingOffer(access.priority,access.invitation);
      if(offer.estado!=="disponible")return {message:offer.estado==="agotado"?"Plazas agotadas.":"Oferta no disponible."};
      return {amount:offer.precio,klarna:offer.klarna,remaining:offer.remaining};
    }
    if(!course.stripe_price_id)return {message:"El curso no tiene precio de Stripe."};
    const stripe=new Stripe(process.env.STRIPE_SECRET_KEY!,{timeout:5000,maxNetworkRetries:0});
    const price=await stripe.prices.retrieve(course.stripe_price_id);
    if(!price.active||price.currency!=="eur"||price.type!=="one_time"||!price.unit_amount||
      (access.capacity && access.amount!==price.unit_amount))return {message:"Revisa el precio del curso en Stripe."};
    return {amount:price.unit_amount,klarna:access.capacity?limitedMethods(price).includes("klarna"):await dynamicKlarna(stripe)};
  }
  const offer=await readOffer(c).catch(()=>({message:"No se pudo comprobar la oferta."}));
  return <section style={{maxWidth:650,margin:"24px auto",lineHeight:1.55}}>
    <a href={"/admin/ventas?curso="+id} style={{color:"var(--oro)"}}>← Ventas del curso</a>
    <p style={{marginTop:36,color:"var(--oro)"}}>Prueba interna · Solo lectura</p>
    <h2 style={{marginBottom:24}}>{c.titulo}</h2>
    <div style={{background:"var(--card)",border:"1px solid var(--borde)",borderRadius:12,padding:24}}>
      {"amount" in offer && offer.amount != null ? <>
        <strong style={{fontSize:32}}>{new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(offer.amount/100)}</strong>
        <p>{offer.klarna?"Puedes pagar con tarjeta o cómodamente a plazos con Klarna.":"Pago con tarjeta"}</p>
        {"remaining" in offer && offer.remaining!=null && <p>Plazas promocionales disponibles: {offer.remaining}</p>}
      </>:<p>{offer.message}</p>}
    </div>
    <p style={{color:"var(--texto-suave)",marginTop:20}}>Esta vista consulta la configuración de Stripe sin abrir una sesión de pago, cobrar ni reservar una plaza.</p>
  </section>;
}
