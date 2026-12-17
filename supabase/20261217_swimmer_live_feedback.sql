-- 17 Dec 2026. Andy: swimmers "see live feedback straight away so if they have their phone poolside they see it during or at
-- the end of the set". The swimmer page asks for today's shared notes every few seconds while it is open. Read-only, scoped
-- to the swimmer behind the device token or signed-in account: notes tagged to them, and group notes from a session they were
-- in (on the Roll; when no Roll was taken, their squad was down for it). A line naming another swimmer is never returned, and
-- a group clip's video is not offered (words only).
create or replace function public.msos_swimmer_live_feedback(p_device_token text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public','extensions','auth' as $function$
declare ath public.athletes; own text;
begin
  if coalesce(p_device_token,'')<>'' then
    select a.* into ath from public.msos_swimmer_devices d join public.athletes a on a.id=d.athlete_id
      where d.token_hash=encode(digest(p_device_token,'sha256'),'hex') and d.revoked_at is null;
  elsif auth.uid() is not null then select a.* into ath from public.athletes a where a.linked_user_id=auth.uid(); end if;
  if ath.id is null then raise exception 'Swimmer access invalid or revoked'; end if;
  own:=lower(split_part(trim(ath.full_name),' ',1));
  return coalesce((select jsonb_agg(x order by x->>'at' desc) from (
    select jsonb_build_object('id',c.id,'type',lower(coalesce(c.capture_type,'text')),'group',c.athlete_id is null,'session_id',c.session_id,
      'block',(select b.title from public.session_blocks b where b.id=c.session_block_id),'at',c.created_at,
      'has_media',c.media_path is not null and c.athlete_id is not null,
      'text',coalesce((select string_agg(l,E'\n' order by n) from regexp_split_to_table(case when coalesce(c.swimmer_text,'')<>'' then c.swimmer_text
          else concat_ws(E'\n',nullif(c.text_content,''),nullif(c.note,'')) end,E'\n') with ordinality t(l,n)
        where not exists(select 1 from public.athletes o where o.organisation_id=ath.organisation_id and o.id<>ath.id
          and length(split_part(trim(o.full_name),' ',1))>2 and lower(split_part(trim(o.full_name),' ',1))<>own
          and position(split_part(trim(o.full_name),' ',1) in l)>0
          and l ~ ('\m'||regexp_replace(split_part(trim(o.full_name),' ',1),'([^[:alnum:]])','\\\1','g')||'\M'))),'')) x
    from public.captures c
    where c.organisation_id=ath.organisation_id and c.audience in('shared','swimmer') and c.id not like 'meetobs-%'
      and left(ltrim(coalesce(c.note,'')),1)<>'{' and c.created_at>now()-interval '12 hours'
      and (c.athlete_id=ath.id or (c.athlete_id is null and c.session_id is not null and case
        when exists(select 1 from public.attendance t where t.session_id=c.session_id and t.status in('present','modified','late'))
        then exists(select 1 from public.attendance t where t.session_id=c.session_id and t.athlete_id=ath.id and t.status in('present','modified','late'))
        else exists(select 1 from public.sessions s where s.id=c.session_id and ath.squad=any(s.squads)) end))
    order by c.created_at desc limit 20) q),'[]'::jsonb);
end $function$;
revoke all on function public.msos_swimmer_live_feedback(text) from public;
grant execute on function public.msos_swimmer_live_feedback(text) to anon, authenticated;
