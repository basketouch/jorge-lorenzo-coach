import {NextRequest,NextResponse} from "next/server";
import type Stripe from "stripe";
import {installmentsProcessingEnabled,expectedLivemode,installmentMarker,installmentWebhookSecret,asId} from "@/lib/course-installments/model";
import {planStore} from "@/lib/course-installments/store";
import {sandboxStripe,pilotPrices,registerFirst,reconcileInvoice,blockRisk} from "@/lib/course-installments/stripe";

export async function POST(req:NextRequest){
  if(!installmentsProcessingEnabled())return NextResponse.json({error:"No disponible"},{status:404});
  const stripe=sandboxStripe();
  let event:Stripe.Event;
  try {event=stripe.webhooks.constructEvent(await req.text(),req.headers.get("stripe-signature")??"",installmentWebhookSecret()!);}
  catch{return NextResponse.json({error:"Firma inválida"},{status:401});}
  if(event.livemode!==expectedLivemode())return NextResponse.json({error:"Evento de otro entorno"},{status:403});
  try {
    const store=planStore();
    if(event.type==="checkout.session.completed"||event.type==="checkout.session.async_payment_succeeded"){
      const cs=event.data.object as Stripe.Checkout.Session;
      if(cs.metadata?.kind===installmentMarker())await registerFirst(stripe,store,cs.id,pilotPrices());
    } else if(event.type==="invoice.paid"||event.type==="invoice.overpaid"||event.type==="invoice.payment_failed"||event.type==="invoice.payment_action_required"||event.type==="invoice.finalization_failed"||event.type==="invoice.finalized"||event.type==="invoice.voided"||event.type==="invoice.marked_uncollectible"){
      await reconcileInvoice(stripe,store,(event.data.object as Stripe.Invoice).id);
    } else if(event.type==="charge.refunded"||event.type==="charge.dispute.created"||event.type==="radar.early_fraud_warning.created"){
      const obj=event.data.object as Stripe.Charge|Stripe.Dispute|Stripe.Radar.EarlyFraudWarning;
      let pi=asId(obj.payment_intent);
      if(!pi&&"charge" in obj){
        const id=asId(obj.charge);
        if(id)pi=asId((await stripe.charges.retrieve(id)).payment_intent);
      }
      if(pi)await blockRisk(stripe,store,pi,event.type);
    }
    return NextResponse.json({ok:true});
  }catch{return NextResponse.json({error:"Reconciliación pendiente"},{status:503});}
}
