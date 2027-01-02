import { authorizeFinance } from "@/lib/course-installments/finance-auth";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-admin";
import { liveSchemaReady } from "@/lib/course-installments/model";

export const dynamic = "force-dynamic";
export const revalidate = 0;
const headers={"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"};
const bad=(status:number)=>NextResponse.json({error:"No disponible"},{status,headers});
export async function GET(req:NextRequest){
  // Separate read-only integration; not tied to payment processing/sales switches.
  if(!liveSchemaReady()||process.env.LAB_INSTALLMENTS_FINANCE_READ_ENABLED!=="1")return bad(404);
  if(!authorizeFinance(req.headers.get("x-finance-read-key"),process.env.LAB_INSTALLMENTS_FINANCE_READ_KEY))return bad(401);
  if(req.nextUrl.searchParams.size!==0)return bad(400);
  const {data,error}=await createAdminClient().rpc("finance_lab_installments_snapshot");
  if(error||data?.complete!==true||!Array.isArray(data?.orders)||!Array.isArray(data?.receipts)||data.orders.length>1000||data.receipts.length>2000)return bad(503);
  // Field projections are explicit in SQL. No buyer, email, card, invoice URL,
  // bank data, access token or provider secret can cross this boundary.
  const orders=data.orders.map((o:Record<string,unknown>)=>({
    order_id:o.order_id,course_id:o.course_id,contract_gross_minor:o.contract_gross_minor,currency:o.currency,order_paid_first_at:o.order_paid_first_at,stage:o.stage,
    confirmed_gross_minor:o.confirmed_gross_minor,remaining_gross_minor:o.remaining_gross_minor,first_intent_id:o.first_intent_id,second_intent_id:o.second_intent_id,invoice_id:o.invoice_id,
    fiscal_invoice_number:o.fiscal_invoice_number,fiscal_issued_at:o.fiscal_issued_at,fiscal_base_minor:o.fiscal_base_minor,fiscal_tax_minor:o.fiscal_tax_minor,due_at:o.due_at,review_reason:o.review_reason,fiscal_status:o.fiscal_status
  }));
  const receipts=data.receipts.map((r:Record<string,unknown>)=>({
    order_id:r.order_id,course_id:r.course_id,installment:r.installment,stripe_payment_id:r.stripe_payment_id,gross_minor:r.gross_minor,currency:r.currency,paid_at:r.paid_at,review_reason:r.review_reason
  }));
  return NextResponse.json({schema:"basketouch-lab-installments-v1",complete:true,generatedAt:new Date().toISOString(),orders,receipts},{headers});
}
