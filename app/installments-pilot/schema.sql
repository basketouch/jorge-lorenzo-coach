-- SANDBOX ONLY. Not an automatically deployed migration. Apply only to a disposable database.
-- The production release needs fiscal, risk, account deletion and recovery review.
begin;
create table public.course_installment_plans (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 course_id integer not null references public.cursos(id),
 terms_version text not null check (terms_version='lab-2-cobros-v1'),
 stage text not null default 'reserved' check(stage in ('reserved','first_paid','scheduled','billing_review','payment_failed','settled','review')),
 checkout_id text unique, first_intent_id text unique, customer_id text unique,
 method_id text, invoice_id text unique, second_intent_id text unique,
 first_paid_at timestamptz, second_paid_at timestamptz, due_at timestamptz,
 invoice_finalized_at timestamptz, billing_issue text, second_attempt_at timestamptz,
 review_reason text,
 created_at timestamptz not null default now(),
 unique(user_id,course_id),
 check(course_id=2),
 check(first_paid_at is null or due_at=first_paid_at+interval '720 hours'),
 check(second_paid_at is null or (first_paid_at is not null and second_intent_id is not null)),
 check(stage<>'settled' or second_paid_at is not null)
);
alter table public.course_installment_plans enable row level security;
revoke all on public.course_installment_plans from public,anon,authenticated;
grant select,insert,update on public.course_installment_plans to service_role;
-- Do not put an unpaid plan in compras; preserve any existing paid purchase.
create or replace function public.tiene_acceso(p_curso_id integer) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (
 exists(select 1 from public.compras where user_id=auth.uid() and curso_id=p_curso_id) or
 exists(select 1 from public.course_installment_plans p
  where p.user_id=auth.uid() and p.course_id=p_curso_id and p.review_reason is null
   and p.first_paid_at is not null and (
     (p.stage='settled' and p.second_paid_at is not null) or
     (p.stage='billing_review' and p.billing_issue is not null) or
     (p.stage in ('first_paid','scheduled','payment_failed') and now()<greatest(p.due_at,p.invoice_finalized_at)+interval '168 hours')
   ))
 );
$$;
revoke all on function public.tiene_acceso(integer) from public,anon;
grant execute on function public.tiene_acceso(integer) to authenticated,service_role;
-- Read-only fiscal reconciliation inputs. These are gross confirmed receipts,
-- not VAT declarations or net collections; flagged plans need charge-level reconciliation.
create view public.course_installment_cash_ledger with (security_invoker=true) as
 select id as order_id, course_id, 1 as installment, first_intent_id as stripe_payment_id,
  12500 as gross_minor, 'EUR'::text as currency, first_paid_at as paid_at, coalesce(review_reason,billing_issue) as review_reason
 from public.course_installment_plans where first_paid_at is not null
 union all
 select id,course_id,2,second_intent_id,12499,'EUR'::text,second_paid_at,coalesce(review_reason,billing_issue)
 from public.course_installment_plans where second_paid_at is not null;
revoke all on public.course_installment_cash_ledger from public,anon,authenticated;
grant select on public.course_installment_cash_ledger to service_role;
-- Order-level reconciliation: one commercial order, distinct cash movements.
-- Do not infer the VAT quarter, invoice number or refunded balance from this view.
create view public.course_installment_order_reconciliation with (security_invoker=true) as
 select p.id as order_id,p.course_id,24999 as contract_gross_minor,'EUR'::text as currency,
  p.first_paid_at as order_paid_first_at,p.stage,
  case when p.first_paid_at is not null then 12500 else 0 end
    +case when p.second_paid_at is not null then 12499 else 0 end as confirmed_gross_minor,
  24999-case when p.first_paid_at is not null then 12500 else 0 end
    -case when p.second_paid_at is not null then 12499 else 0 end as remaining_gross_minor,
  p.first_intent_id,p.second_intent_id,p.invoice_id,
  coalesce(p.review_reason,p.billing_issue) as review_reason,
  case when p.invoice_id is not null then 'stripe_document_pending_reconciliation' else 'pending_fiscal_document' end::text as fiscal_status
 from public.course_installment_plans p where p.first_paid_at is not null;
revoke all on public.course_installment_order_reconciliation from public,anon,authenticated;
grant select on public.course_installment_order_reconciliation to service_role;
commit;
