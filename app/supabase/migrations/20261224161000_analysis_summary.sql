create or replace function public.analysis_summary(
  page_path text, since_at timestamptz, until_at timestamptz, excluded text[]
) returns table (
  channel text, tag text, views bigint, visitors bigint, plays bigint, viewers bigint,
  avg_seconds numeric, p25 bigint, p50 bigint, p75 bigint, p90 bigint,
  clicks bigint, clickers bigint
) language sql stable security invoker set search_path = '' as $$
  with e as (
    select source, campaign, anonymous_id, video_id, playback_id, event_name,
           max(seconds) as elapsed, max(percent) as pct, count(*) as hits
    from public.analysis_events
    where path in (page_path, page_path || '/')
      and created_at >= since_at and created_at < coalesce(until_at, now())
      and (content is null or not (content = any(coalesce(excluded, '{}'::text[]))))
    group by source,campaign,anonymous_id,video_id,playback_id,event_name
  )
  select case when grouping(source)=0 then coalesce(source,'unknown') end,
    case when grouping(campaign)=0 then coalesce(campaign,'') end,
    coalesce(sum(hits) filter(where event_name='page_viewed'),0)::bigint,
    count(distinct anonymous_id) filter(where event_name='page_viewed'),
    count(*) filter(where elapsed>0),
    count(distinct anonymous_id) filter(where elapsed>0),
    round(avg(elapsed) filter(where elapsed>0)),
    count(*) filter(where pct>=25),count(*) filter(where pct>=50),
    count(*) filter(where pct>=75),count(*) filter(where pct>=90),
    coalesce(sum(hits) filter(where event_name='course_program'),0)::bigint,
    count(distinct anonymous_id) filter(where event_name='course_program')
  from e group by grouping sets ((), (source,campaign))
  order by 3 desc;
$$;
revoke all on function public.analysis_summary(text,timestamptz,timestamptz,text[]) from public, anon, authenticated;
grant execute on function public.analysis_summary(text,timestamptz,timestamptz,text[]) to service_role;
