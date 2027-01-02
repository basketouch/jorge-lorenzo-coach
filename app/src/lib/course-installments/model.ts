import { createHash } from "node:crypto";
// Fixed-price pilot. No subscription; one fiscal invoice and two payments.
export const LAB_PLAN = Object.freeze({ slug: "laboratorio-2526", courseId: 2, total: 24999, first: 12500, second: 12499, currency: "eur", days: 30, graceDays: 7 });
export const TERMS_VERSION = "lab-2-cobros-v1";
export const MARKER = "lab_two_payments_test";
export const LIVE_MARKER = "lab_two_payments_v1";
const LIVE_JLC_URL = "https://otsbpiukzftacmvmkajy.supabase.co";
export type Stage = "reserved" | "first_paid" | "scheduled" | "billing_review" | "payment_failed" | "settled" | "review";
export type Plan = {
  id: string; user_id: string; course_id: number; stage: Stage;
  checkout_id: string | null; first_intent_id: string | null; customer_id: string | null;
  method_id: string | null; invoice_id: string | null; second_intent_id: string | null;
  first_paid_at: string | null; second_paid_at: string | null; due_at: string | null;
  invoice_finalized_at?: string | null; billing_issue?: string | null; second_attempt_at?: string | null;
  review_reason: string | null; created_at: string;
  checkout_generation?: number; checkout_attempt_at?: string | null;
  fiscal_invoice_number?:string|null; fiscal_issued_at?:string|null; fiscal_base_minor?:number|null; fiscal_tax_minor?:number|null;
};
export function dueFromFirstPaid(seconds: number) {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) throw new Error("Invalid payment date");
  return seconds + LAB_PLAN.days * 86400;
}
export function asId(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") return value.id;
  return null;
}
export function accessAllowed(plan: Plan, now = Date.now()) {
  if (plan.review_reason || !plan.first_paid_at) return false;
  if (plan.stage === "settled" && !!plan.second_paid_at) return true;
  // Stripe could not issue the charge, so do not penalize the learner while
  // the supplier investigates. This is not a permanent entitlement.
  if(plan.stage==="billing_review"&&plan.billing_issue)return true;
  const graceStart=Math.max(Date.parse(plan.due_at??""),Date.parse(plan.invoice_finalized_at??plan.due_at??""));
  return ["first_paid","scheduled","payment_failed"].includes(plan.stage) &&
    now < graceStart + LAB_PLAN.graceDays * 86400000;
}
// Only confirmed cash, never promised revenue or duplicate rows.
export function paymentSummary(plan: Plan) {
  const received = (plan.first_paid_at ? LAB_PLAN.first : 0) + (plan.second_paid_at ? LAB_PLAN.second : 0);
  return { orderId: plan.id, totalMinor: LAB_PLAN.total, receivedMinor: received, outstandingMinor: LAB_PLAN.total - received, currency: LAB_PLAN.currency, needsReview: !!plan.review_reason || !!plan.billing_issue, firstPaidAt: plan.first_paid_at, secondPaidAt: plan.second_paid_at };
}
const productionProjectHashes = new Set(["9b8de6372e07125ee34f2eb83317f5ac200a4e9ff4a7fdafef239eb114454a3b", "97b8f9b2b689240b67a85420ccb1c79bffc1d8c7b93b895be15b3bd799bf0396"]);
export function sandboxEnabled(env: Record<string,string|undefined> = process.env) {
  if (env.VERCEL_ENV === "production" || env.LAB_INSTALLMENTS_LIVE_PROCESSING === "1" || env.LAB_INSTALLMENTS_SANDBOX !== "1" ||
      !/^([sr]k)_test_/.test(env.LAB_INSTALLMENTS_STRIPE_KEY ?? "") ||
      !env.LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET?.startsWith("whsec_") ||
      !/^pmc_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_TEST_PMC ?? "") ||
      !/^price_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_FIRST_PRICE ?? "") ||
      !/^price_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_TOTAL_PRICE ?? "")) return false;
  try {
    const db = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    const expected = env.LAB_INSTALLMENTS_ISOLATED_DB_URL;
    const project = db.hostname.split(".")[0];
    return !!expected && db.origin === new URL(expected).origin &&
      !productionProjectHashes.has(createHash("sha256").update(project).digest("hex")) &&
      (!!env.SUPABASE_SERVICE_ROLE_KEY && !!env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  } catch { return false; }
}

/** Production is never implicit. Schema/read access, processing, and new sales
 * are separate switches so pausing sales cannot strand already-paid students. */
export function liveSchemaReady(env:Record<string,string|undefined>=process.env){
  return env.VERCEL_ENV==="production"&&env.LAB_INSTALLMENTS_LIVE_SCHEMA_READY==="1"&&
    env.NEXT_PUBLIC_SUPABASE_URL===LIVE_JLC_URL&&!!env.SUPABASE_SERVICE_ROLE_KEY&&!!env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}
export function liveProcessingEnabled(env:Record<string,string|undefined>=process.env){
  return liveSchemaReady(env)&&env.LAB_INSTALLMENTS_LIVE_PROCESSING==="1"&&env.LAB_INSTALLMENTS_SANDBOX!=="1"&&
    /^rk_live_[A-Za-z0-9_]+$/.test(env.LAB_INSTALLMENTS_LIVE_STRIPE_KEY??"")&&
    /^whsec_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_LIVE_WEBHOOK_SECRET??"")&&
    /^pmc_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_LIVE_PMC??"")&&
    /^price_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_LIVE_FIRST_PRICE??"")&&
    /^price_[A-Za-z0-9]+$/.test(env.LAB_INSTALLMENTS_LIVE_TOTAL_PRICE??"");
}
export function installmentsSchemaReady(env:Record<string,string|undefined>=process.env){
  return sandboxEnabled(env)||liveSchemaReady(env);
}
export function installmentsProcessingEnabled(env:Record<string,string|undefined>=process.env){
  return sandboxEnabled(env)||liveProcessingEnabled(env);
}
export function installmentsSalesEnabled(env:Record<string,string|undefined>=process.env){
  return sandboxEnabled(env)||(liveProcessingEnabled(env)&&env.LAB_INSTALLMENTS_LIVE_SALES==="1");
}
export function expectedLivemode(env:Record<string,string|undefined>=process.env){
  return liveProcessingEnabled(env);
}
export function installmentMarker(env:Record<string,string|undefined>=process.env){
  return expectedLivemode(env)?LIVE_MARKER:MARKER;
}
export function isInstallmentMarker(kind:unknown){return kind===MARKER||kind===LIVE_MARKER;}
export function installmentWebhookSecret(env:Record<string,string|undefined>=process.env){
  return liveProcessingEnabled(env)?env.LAB_INSTALLMENTS_LIVE_WEBHOOK_SECRET:env.LAB_INSTALLMENTS_STRIPE_WEBHOOK_SECRET;
}
