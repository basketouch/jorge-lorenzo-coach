/** Replay selected actual Stripe TEST data without an API key or real API calls.
 * This verifies production payment-check code against real TEST evidence, not
 * Stripe-origin webhook delivery or Supabase Auth. Requires sanitized fixture. */
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {registerHooks} from "node:module";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import StripeSDK from "stripe";
if(!process.env.STRIPE_TEST_EVIDENCE_FILE)throw Error("Supply sanitized Stripe TEST evidence JSON; no secrets");
const evidence=JSON.parse(await readFile(process.env.STRIPE_TEST_EVIDENCE_FILE,"utf8"));
assert.equal(evidence.mode,"after");
const early=evidence.links.find(x=>x.tier==="early"),regular=evidence.links.find(x=>x.tier==="regular");
const actual=evidence.gift.session;
assert(early&&regular&&actual&&evidence.paymentEvent);
assert.equal(early.livemode,false);assert.equal(regular.livemode,false);assert.equal(actual.livemode,false);
assert.equal(early.price.unit_amount,9999);assert.equal(regular.price.unit_amount,12000);
assert.equal(early.cap.limit,10);assert.equal(regular.cap.limit,20);assert.equal(early.paidCount,0);assert.equal(regular.paidCount,1);
assert.equal(actual.payment_link,regular.id);assert.equal(actual.payment_status,"paid");assert.equal(actual.customer_details.email,"gift-buyer@example.invalid");
assert.equal(evidence.paymentEvent.data.object.id,actual.id);
process.env.STRIPE_SECRET_KEY="sk_test_fixture_only";
process.env.SCOUTING_EARLY_LINK_ID=early.id;process.env.SCOUTING_EARLY_PRICE_ID=early.price.id;
process.env.SCOUTING_REGULAR_LINK_ID=regular.id;process.env.SCOUTING_REGULAR_PRICE_ID=regular.price.id;
const state={lineItems:evidence.gift.lineItems};
globalThis.__stripeGiftEvidence=state;
const stubs={
 stripe:`const f=globalThis.__stripeGiftEvidence;export default class Stripe{checkout={sessions:{listLineItems:async()=>({data:f.lineItems,has_more:false})}}};`,
 "./scouting-december":"export const decemberStock=()=>({}),decemberCheckout=()=>null,confirmDecember=()=>false,deadline=0;",
 "./course-capacity":"export const allocation=()=>({}),expandLink=()=>null,seatCounts=()=>({});",
 "./scouting-private":"export const inventory=()=>[],privateCheckout=()=>null,confirmPrivateSeat=()=>false;",
 "@/lib/supabase-admin":"export const createAdminClient=()=>{throw Error('No external DB in payment-check test');};"
};
registerHooks({resolve(s,c,n){
 if(s in stubs)return {url:"data:text/javascript,"+encodeURIComponent(stubs[s]),shortCircuit:true};
 if(s==="./course-gift-token")return {url:pathToFileURL(resolve(import.meta.dirname,"../src/lib/course-gift-token.ts")).href,shortCircuit:true};
 return n(s,c)
}});
const {verifyScoutingPayment,scoutingSession}=await import("../src/lib/scouting-payment-links.ts");
const {giftIntentDigest}=await import("../src/lib/course-gifts.ts");
test("Actual sandbox €120 paid fixture consumes exactly 1 of 20 on common regular link; validates actual catalog logic",async()=>{
 assert.equal(scoutingSession(actual)?.price,12000);
 assert(await verifyScoutingPayment(actual));
 assert.equal(giftIntentDigest(actual.client_reference_id),evidence.gift.intentHash);
 for(const patch of [{amount_total:9999},{currency:"usd"},{payment_status:"unpaid"},{status:"open"},{payment_link:early.id}])
  assert.equal(await verifyScoutingPayment({...actual,...patch}),false);
 state.lineItems=[{...evidence.gift.lineItems[0],quantity:2}];assert.equal(await verifyScoutingPayment(actual),false);
 state.lineItems=[{...evidence.gift.lineItems[0],price:{...evidence.gift.lineItems[0].price,id:early.price.id}}];assert.equal(await verifyScoutingPayment(actual),false);
 state.lineItems=evidence.gift.lineItems;
});
test("Documented Adaptive Pricing shape uses same EUR integration amount, separate presentment currency; tax-inclusive total is preserved",async()=>{
 // Illustrative converted presentment, not a second Stripe sandbox transaction.
 const converted={...actual,currency:"eur",amount_total:12000,presentment_details:{presentment_amount:18500,presentment_currency:"cad"},
  total_details:{amount_tax:2083,amount_discount:0,amount_shipping:0}};
 assert(await verifyScoutingPayment(converted));
 assert.equal(await verifyScoutingPayment({...converted,currency:"cad",amount_total:18500}),false);
});
test("Actual Stripe TEST event payload, locally signed fixture verifies via genuine Stripe SDK; no delivery claim",()=>{
 const sdk=new StripeSDK("sk_test_fixture_only"),secret="whsec_local_fixture_only";
 const body=JSON.stringify(evidence.paymentEvent);
 const valid=sdk.webhooks.generateTestHeaderString({payload:body,secret});
 const parsed=sdk.webhooks.constructEvent(body,valid,secret);
 assert.equal(parsed.data.object.livemode,false);assert.equal(parsed.data.object.id,actual.id);
 assert.throws(()=>sdk.webhooks.constructEvent(body,valid,"whsec_wrong_fixture"));
});
