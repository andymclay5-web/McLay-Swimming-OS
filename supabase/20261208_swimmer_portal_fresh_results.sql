-- 8 Dec 2026 (applied live): the swimmer page keeps itself current without the coach's phone. Official results that
-- reach the cloud after the swimmer's page was last published come back with the snapshot, scoped to that swimmer.
create or replace function public.msos_swimmer_fresh_results(p_athlete_id text, p_since timestamptz)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(x order by x->>'date' desc, x->>'event'),'[]'::jsonb) from (
    select jsonb_build_object(
      'date', r.result_date, 'meet', coalesce(m.meet_name,''), 'course', r.course, 'distance', r.distance,
      'stroke', case when r.stroke='Individual Medley' then 'IM' else r.stroke end,
      'round', r.round, 'time', r.result_time_text, 'seconds', r.result_time_seconds,
      'place', r.official_place, 'splits', r.splits) x
    from public.race_results r left join public.meets m on m.id=r.meet_id
    where r.athlete_id=p_athlete_id and coalesce(r.approved,false) and coalesce(r.relay_result,false)=false
      and coalesce(r.intermediate_split,false)=false and r.result_time_seconds>0
      and r.course in ('SCM','LCM') and r.created_at>p_since
    order by r.result_date desc limit 40) q;
$$;
revoke execute on function public.msos_swimmer_fresh_results(text,timestamptz) from public, anon, authenticated;
-- msos_swimmer_portal_snapshot(text) and mclay_swimmer_portal_snapshot() now also return
-- 'fresh_results', public.msos_swimmer_fresh_results(row.athlete_id,row.published_at) (bodies otherwise unchanged).
