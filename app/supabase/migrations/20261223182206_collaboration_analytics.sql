create table public.collaboration_analytics (
  id uuid primary key default gen_random_uuid(),
  entity text not null,
  campaign text not null,
  anonymous_id uuid not null,
  event_name text not null check (event_name in ('page_viewed','cta_clicked','video_progress')),
  video_id uuid,
  playback_id uuid,
  seconds integer check (seconds between 0 and 86400),
  percent integer check (percent between 0 and 100),
  occurred_at timestamptz not null default now(),
  check ((event_name = 'video_progress' and video_id is not null and playback_id is not null and seconds is not null and percent is not null) or
    (event_name <> 'video_progress' and video_id is null and playback_id is null and seconds is null and percent is null))
);
alter table public.collaboration_analytics enable row level security;
revoke all on public.collaboration_analytics from anon, authenticated, public;
grant select,insert on public.collaboration_analytics to service_role;
create index collaboration_analytics_entity_event_idx on public.collaboration_analytics(entity,event_name,occurred_at);
create function public.collaboration_analytics_summary()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with base as (
    select * from public.collaboration_analytics
  ), web as (
    select entity, campaign,
      count(*) filter (where event_name='page_viewed') as views,
      count(distinct anonymous_id) filter (where event_name='page_viewed') as visitors,
      count(*) filter (where event_name='cta_clicked') as clicks,
      count(distinct anonymous_id) filter (where event_name='cta_clicked') as clickers,
      count(distinct anonymous_id) filter (where event_name='video_progress') as viewers
    from base group by grouping sets ((entity,campaign),(entity))
  ), playbacks as (
    select entity,campaign,video_id,anonymous_id,playback_id,max(seconds) seconds,max(percent) percent
    from base where event_name='video_progress' group by 1,2,3,4,5
  ), videos as (
    select entity,campaign,video_id,count(distinct anonymous_id) viewers,count(*) plays,sum(seconds) seconds,
      round(avg(percent)) percent,
      count(distinct anonymous_id) filter(where percent>=25) p25,
      count(distinct anonymous_id) filter(where percent>=50) p50,
      count(distinct anonymous_id) filter(where percent>=75) p75,
      count(distinct anonymous_id) filter(where percent>=100) p100
    from playbacks group by grouping sets ((entity,campaign,video_id),(entity,video_id))
  )
  select jsonb_build_object('web',coalesce((select jsonb_agg(to_jsonb(web)) from web),'[]'::jsonb),
    'videos',coalesce((select jsonb_agg(to_jsonb(videos)) from videos),'[]'::jsonb));
$$;
revoke all on function public.collaboration_analytics_summary() from public,anon,authenticated;
grant execute on function public.collaboration_analytics_summary() to service_role;
