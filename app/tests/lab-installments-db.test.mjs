import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const {PGlite}=await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
test("isolated PostgreSQL: access and private ledger, no incomplete purchase row",async()=>{
 const db=new PGlite();
 const buyer="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222";
 try{
  await db.exec(await readFile(new URL("./course-purchase-outbox.sql",import.meta.url),"utf8"));
  await db.exec(`insert into public.cursos values (2);
    create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
  `);
  await db.exec(await readFile(new URL("../installments-pilot/schema.sql",import.meta.url),"utf8"));
  await db.exec(`insert into public.course_installment_plans(user_id,course_id,terms_version)
    values ('${buyer}',2,'lab-2-cobros-v1');`);
  await assert.rejects(db.exec(`insert into public.course_installment_plans(user_id,course_id,terms_version) values ('${buyer}',2,'lab-2-cobros-v1')`));
  async function access(id,course){
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${id}',false)`);
    try{return (await db.query("select public.tiene_acceso($1::integer) as allowed",[course])).rows[0].allowed}
    finally{await db.exec("reset role")}
  }
  assert.equal(await access(buyer,1),true); // existing full payment unaffected
  assert.equal(await access(buyer,2),false); // reserved is not paid
  assert.equal(await access(other,2),false);
  await db.exec(`update public.course_installment_plans set stage='scheduled',first_intent_id='pi_first',
    first_paid_at=now(),due_at=now()+interval '720 hours' where user_id='${buyer}'`);
  assert.equal(await access(buyer,2),true);assert.equal(await access(other,2),false);
  assert.equal((await db.query("select count(*)::int as n from public.compras where curso_id=2")).rows[0].n,0);
  await db.exec("set role authenticated");
  try{
    await assert.rejects(db.query("select * from public.course_installment_plans"));
    await assert.rejects(db.exec("update public.course_installment_plans set stage='settled'"));
  }finally{await db.exec("reset role")}
  await db.exec(`update public.course_installment_plans set stage='payment_failed',
     first_paid_at=now()-interval '912 hours',due_at=now()-interval '192 hours'`);
  assert.equal(await access(buyer,2),false);
  await db.exec("update public.course_installment_plans set stage='billing_review',billing_issue='invoice_finalization_failed'");
  assert.equal(await access(buyer,2),true);assert.equal(await access(other,2),false);
  await db.exec("update public.course_installment_plans set stage='payment_failed',billing_issue=null,invoice_finalized_at=now()");
  assert.equal(await access(buyer,2),true);
  await assert.rejects(db.exec("update public.course_installment_plans set stage='settled'"));
  await db.exec("update public.course_installment_plans set stage='settled',second_paid_at=now(),second_intent_id='pi_second'");
  assert.equal(await access(buyer,2),true);assert.equal(await access(other,2),false);
  await db.exec("update public.course_installment_plans set first_paid_at='2027-03-20T12:00:00Z',due_at='2027-04-19T12:00:00Z',second_paid_at='2027-04-19T12:00:00Z'");
  const ledger=(await db.query("select order_id,installment,gross_minor,extract(quarter from paid_at)::int as quarter from public.course_installment_cash_ledger order by installment")).rows;
  const orders=(await db.query("select contract_gross_minor,confirmed_gross_minor,remaining_gross_minor,fiscal_status from public.course_installment_order_reconciliation")).rows;
  assert.deepEqual(orders,[{contract_gross_minor:24999,confirmed_gross_minor:24999,remaining_gross_minor:0,fiscal_status:"pending_fiscal_document"}]);
  assert.equal(ledger.length,2);assert.equal(ledger[0].order_id,ledger[1].order_id);
  assert.deepEqual(ledger.map(r=>[r.installment,r.gross_minor,r.quarter]),[[1,12500,1],[2,12499,2]]);
  await db.exec("set role authenticated");
  try{await assert.rejects(db.query("select * from public.course_installment_cash_ledger"));await assert.rejects(db.query("select * from public.course_installment_order_reconciliation"))}finally{await db.exec("reset role")}
  await db.exec("update public.course_installment_plans set stage='review',review_reason='charge.refunded'");
  assert.equal(await access(buyer,2),false);
  assert.equal(await access(buyer,1),true);
 }finally{await db.close()}
});

test("production schema candidate preserves ordinary access, collision trigger, read-only finance projection",async()=>{
 const db=new PGlite();const buyer="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222";
 try{
  await db.exec(await readFile(new URL("./course-purchase-outbox.sql",import.meta.url),"utf8"));
  await db.exec(`insert into public.cursos values (2); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
   grant usage on schema auth to authenticated,anon;
   grant execute on function auth.uid() to authenticated,anon;
   create function public.tiene_acceso(p_curso_id integer) returns boolean language sql security definer as $$select exists(select 1 from public.compras where user_id=auth.uid() and curso_id=p_curso_id)$$;`);
  await db.exec(await readFile(new URL("../installments-pilot/production-schema-candidate.sql",import.meta.url),"utf8"));
  await db.exec("set role anon");
  assert.equal((await db.query("select public.tiene_acceso(2) as allowed")).rows[0].allowed,false);
  await assert.rejects(db.query("select public.finance_lab_installments_snapshot()"));
  await db.exec("reset role");
  await db.exec(`insert into public.course_installment_plans(user_id,course_id,terms_version,stage,first_paid_at,due_at,first_intent_id,invoice_id,fiscal_invoice_number,fiscal_issued_at,fiscal_base_minor,fiscal_tax_minor)
    values ('${buyer}',2,'lab-2-cobros-v1','scheduled',now(),now()+interval '720h','pi_fixture','in_fixture','LAB-001',now(),20660,4339);`);
  await db.exec("set role service_role");
  const snapshot=(await db.query("select public.finance_lab_installments_snapshot() as x")).rows[0].x;
  assert.equal(snapshot.complete,true);assert.equal(snapshot.orders.length,1);assert.equal(snapshot.orders[0].fiscal_tax_minor,4339);
  assert.equal(snapshot.receipts.length,1);assert(!("user_id" in snapshot.orders[0]));
  await db.exec("reset role");
  await db.exec(`insert into public.compras(user_id,curso_id,stripe_session_id) values ('${buyer}',2,'ordinary_paid_fixture');`);
  assert.equal((await db.query("select review_reason from public.course_installment_plans")).rows[0].review_reason,"ordinary_purchase_exists");
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${buyer}',false)`);
  assert.equal((await db.query("select public.tiene_acceso(2) as allowed")).rows[0].allowed,true);
  await db.exec(`select set_config('request.jwt.claim.sub','${other}',false)`);
  assert.equal((await db.query("select public.tiene_acceso(2) as allowed")).rows[0].allowed,false);
  await assert.rejects(db.query("select public.finance_lab_installments_snapshot()"));
  await db.exec("reset role");
 }finally{await db.close()}
});
