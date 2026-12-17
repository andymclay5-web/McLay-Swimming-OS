-- 18 Dec 2026 (Andy: "Update spelling to what's in meet file that will be correct"). Names now follow the meet files (Madison Mackie,
-- Charly-Estelle Ringland...), but on deck they are still Maddy and Charly. The live feedback page drops a line that names another swimmer;
-- it now knows every first name a swimmer answers to: their own, its first half when hyphenated, and the first name of each other name
-- kept for them (source_profile.results_aliases). Same rule as callNames in engines/evidence.js.
create or replace function public.msos_call_names(p_full_name text, p_profile jsonb) returns text[] language sql immutable set search_path to 'public' as $f$
  select coalesce(array_agg(distinct n),'{}') from (
    select split_part(trim(p_full_name),' ',1) n
    union select split_part(split_part(trim(p_full_name),' ',1),'-',1)
    union select split_part(trim(x->>'name'),' ',1) from jsonb_array_elements(case when jsonb_typeof(p_profile->'results_aliases')='array' then p_profile->'results_aliases' else '[]'::jsonb end) x
    union select split_part(split_part(trim(x->>'name'),' ',1),'-',1) from jsonb_array_elements(case when jsonb_typeof(p_profile->'results_aliases')='array' then p_profile->'results_aliases' else '[]'::jsonb end) x
  ) q where length(n)>2 $f$;
revoke all on function public.msos_call_names(text,jsonb) from public,anon,authenticated;

create or replace function public.msos_swimmer_live_feedback(p_device_token text default null::text)
 returns jsonb language plpgsql stable security definer set search_path to 'public','extensions','auth'
as $function$
declare ath public.athletes; own text[]; others text;
begin
  if coalesce(p_device_token,'')<>'' then
    select a.* into ath from public.msos_swimmer_devices d join public.athletes a on a.id=d.athlete_id
      where d.token_hash=encode(digest(p_device_token,'sha256'),'hex') and d.revoked_at is null;
  elsif auth.uid() is not null then select a.* into ath from public.athletes a where a.linked_user_id=auth.uid(); end if;
  if ath.id is null then raise exception 'Swimmer access invalid or revoked'; end if;
  own:=array(select lower(n) from unnest(public.msos_call_names(ath.full_name,ath.source_profile)) n);
  select '\m('||string_agg(distinct regexp_replace(n,'([^[:alnum:]])','\\\1','g'),'|')||')\M' into others
    from public.athletes o cross join lateral unnest(public.msos_call_names(o.full_name,o.source_profile)) n
    where o.organisation_id=ath.organisation_id and o.id<>ath.id and lower(n)<>all(own);
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id',c.id,'type',lower(coalesce(c.capture_type,'text')),'group',c.athlete_id is null and coalesce(cardinality(c.athlete_ids),0)<>1,
      'tagged',public.msos_capture_is_for(c,ath.id),'session_id',c.session_id,
      'block',(select b.title from public.session_blocks b where b.id=c.session_block_id),'at',c.created_at,
      'has_media',c.media_path is not null and public.msos_capture_is_for(c,ath.id),
      'text',coalesce((select string_agg(l,E'\n' order by n) from regexp_split_to_table(case when coalesce(c.swimmer_text,'')<>'' then c.swimmer_text
          else concat_ws(E'\n',nullif(c.text_content,''),nullif(c.note,'')) end,E'\n') with ordinality t(l,n)
        where others is null or l !~ others),'')) x
    from public.captures c
    where c.organisation_id=ath.organisation_id and c.audience in('shared','swimmer') and c.id not like 'meetobs-%'
      and left(ltrim(coalesce(c.note,'')),1)<>'{' and c.created_at>now()-interval '12 hours'
      and (public.msos_capture_is_for(c,ath.id) or (c.athlete_id is null and c.session_id is not null
        -- nobody tagged: the whole session. The list lands half a second after the capture, so a brand new one waits for it.
        and (c.athlete_ids='{}' or (c.athlete_ids is null and c.created_at<now()-interval '1 minute')) and case
        when exists(select 1 from public.attendance t where t.session_id=c.session_id and t.status in('present','modified','late'))
        then exists(select 1 from public.attendance t where t.session_id=c.session_id and t.athlete_id=ath.id and t.status in('present','modified','late'))
        else exists(select 1 from public.sessions s where s.id=c.session_id and ath.squad=any(s.squads)) end))
    order by c.created_at desc limit 20) q),'[]'::jsonb);
end $function$;
