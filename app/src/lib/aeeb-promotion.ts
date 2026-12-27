import "server-only";
import Stripe from "stripe";

const CODE = "AEEB";
const COUPON = "aeeb-laboratorio-2526-50eur";
const EXPIRY = Math.floor(Date.parse("2027-09-01T00:00:00+02:00") / 1000);

// Provisiona exclusivamente la promoción de la AEEB si todavía no existe.
// No modifica cupones ni promociones de otras entidades ni reactiva códigos desactivados.
export async function aeebPromotion(stripe: Stripe, priceId: string): Promise<string | null> {
  if (Date.now() >= EXPIRY * 1000) return null;
  const price = await stripe.prices.retrieve(priceId);
  if (!price.active || price.currency !== "eur" || price.unit_amount !== 24999 || price.type !== "one_time") return null;
  const product = typeof price.product === "string" ? price.product : price.product.id;
  const matches = await stripe.promotionCodes.list({ code: CODE, limit: 100 });
  async function valid(promo: Stripe.PromotionCode) {
    if (!promo.active || promo.customer || promo.customer_account || !promo.promotion.coupon) return false;
    const couponId = typeof promo.promotion.coupon === "string" ? promo.promotion.coupon : promo.promotion.coupon.id;
    const coupon = await stripe.coupons.retrieve(couponId, { expand: ["applies_to"] });
    return coupon.valid && coupon.amount_off === 5000 && coupon.currency === "eur" &&
      coupon.duration === "once" && coupon.applies_to?.products.includes(product);
  }
  if (matches.data.length) {
    const existing = matches.data.find(promo => promo.active && !promo.customer && !promo.customer_account);
    return existing && await valid(existing) ? existing.id : null;
  }
  const coupon = await stripe.coupons.create({
    id: COUPON, name: "Laboratorio 25/26 · AEEB", amount_off: 5000, currency: "eur", duration: "once",
    applies_to: { products: [product] }, redeem_by: EXPIRY,
  }, { idempotencyKey: COUPON }).catch(async () => stripe.coupons.retrieve(COUPON, { expand: ["applies_to"] }));
  // Verifica que un objeto preexistente con este ID tiene las condiciones correctas antes de reutilizarlo.
  const verified = await stripe.coupons.retrieve(coupon.id, { expand: ["applies_to"] });
  if (!verified.valid || verified.amount_off !== 5000 || verified.currency !== "eur" ||
    verified.duration !== "once" || !verified.applies_to?.products.includes(product)) return null;
  const promo = await stripe.promotionCodes.create({
    code: CODE, promotion: { type: "coupon", coupon: coupon.id }, expires_at: EXPIRY,
    metadata: { entidad: "aeeb", curso: "laboratorio-2526" },
  }, { idempotencyKey: "aeeb-laboratorio-2526-promo-v1" }).catch(async () => {
    const list = await stripe.promotionCodes.list({ code: CODE, active: true, limit: 100 });
    return list.data.find(p => !p.customer && !p.customer_account) ?? null;
  });
  return promo && await valid(promo) ? promo.id : null;
}
