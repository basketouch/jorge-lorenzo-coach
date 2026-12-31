import type Stripe from "stripe";

// Limited sales use an explicit list. Never infer Klarna from the global
// setting for a card-only checkout. Opt in on the Stripe Price, per course.
export function limitedMethods(price: Pick<Stripe.Price,"metadata"|"currency"|"type">): ("card"|"klarna")[] {
  return price.metadata?.klarna==="true" && price.currency==="eur" && price.type==="one_time"
    ? ["card","klarna"] : ["card"];
}

// Direct sales without a quota use Stripe's dynamic Checkout configuration.
// A missing permission must not interrupt course opening or advertise credit.
export async function dynamicKlarna(stripe:Stripe) {
  try {
    for await(const config of stripe.paymentMethodConfigurations.list({limit:100},{timeout:4000,maxNetworkRetries:0})){
      if(config.is_default && config.livemode && config.active && !config.application && !config.parent)
        return config.klarna?.available===true && config.card?.available===true;
    }
  } catch {
    console.warn("No se pudo verificar Klarna para el correo de venta directa.");
  }
  return false;
}
