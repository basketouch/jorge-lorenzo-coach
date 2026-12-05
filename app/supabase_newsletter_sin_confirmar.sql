-- Estado "unconfirmed" (sin confirmar): suscriptores que no respondieron a la reconfirmación
-- de diciembre de 2026. No reciben envíos (el Hub solo escribe a status = 'active'), pero
-- no son una baja: si confirman más tarde con su enlace, vuelven a 'active'.
alter table newsletter_subscribers drop constraint newsletter_subscribers_status_check;
alter table newsletter_subscribers add constraint newsletter_subscribers_status_check
  check (status = any (array['active'::text, 'unsubscribed'::text, 'blocked'::text, 'unconfirmed'::text]));

-- Cierre de la reconfirmación (5 ene 2027): pasa a 'unconfirmed' a quien sigue activo, estaba
-- marcado como pendiente y no confirmó.
-- update newsletter_subscribers
--    set status = 'unconfirmed',
--        metadata = metadata || jsonb_build_object('unconfirmed_at', now()),
--        updated_at = now()
--  where status = 'active'
--    and metadata->>'reconfirmacion_pendiente' = 'true'
--    and not (metadata ? 'reconfirmation');
