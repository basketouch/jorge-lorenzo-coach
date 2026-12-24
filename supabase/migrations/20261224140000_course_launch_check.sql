create function public.course_launch_exclusions(p_slugs text[],p_emails text[]) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'courses',(select jsonb_agg(slug) from public.cursos where slug=any(p_slugs)),
 'blocked',coalesce((select jsonb_agg(lower(trim(email))) from public.newsletter_subscribers
 where status is distinct from 'active' and lower(trim(email))=any(p_emails)),'[]'::jsonb),
 'buyers',coalesce((select jsonb_agg(jsonb_build_array(c.slug,lower(trim(a.email)))) from public.compras p
 join public.cursos c on c.id=p.curso_id join auth.users u on u.id=p.user_id
 left join public.usuarios pr on pr.id=p.user_id
 cross join lateral (values (u.email),(pr.email)) a(email)
 where c.slug=any(p_slugs) and lower(trim(a.email))=any(p_emails)),'[]'::jsonb))
$$;
revoke all on function public.course_launch_exclusions(text[],text[]) from public, anon, authenticated;
grant execute on function public.course_launch_exclusions(text[],text[]) to service_role;