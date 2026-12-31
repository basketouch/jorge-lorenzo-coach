import type Stripe from "stripe";

export function paymentInfo(session: Stripe.Checkout.Session) {
  const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const charge = typeof intent?.latest_charge === "object" ? intent.latest_charge : null;
  if (!session.livemode || session.payment_status !== "paid" || session.amount_total == null ||
      !session.currency || !charge?.paid || charge.amount_captured !== session.amount_total ||
      charge.currency !== session.currency) return null;
  const amount = charge.amount_captured;
  const refunded = charge.amount_refunded;
  return { amount, refunded, currency: charge.currency, intent: intent?.id,
    status: charge.disputed ? "En disputa" : refunded === 0 ? "Pagada" :
      refunded === amount ? "Reembolsada" : "Reembolso parcial" };
}
