-- 18 Dec 2026 (Andy: tagged the whole group, Seth included, "didn't land on his phone"). Applied live as migration
-- capture_several_swimmers_tagged. A capture row holds one swimmer; when several are tagged the list only lived on its evidence link, so the
-- cloud treated "these five" the same as "nobody tagged": no clip, and it went to everyone on the Roll. The list is now kept on the capture,
-- copied from the link each time the link is saved. Adds only.
alter table public.captures add column if not exists athlete_ids text[];
create or replace function public.msos_capture_tagged_swimmers() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.purpose='v4_evidence_identity' and new.capture_id is not null and jsonb_typeof(new.structured_data->'v4_athlete_ids')='array' then
    update public.captures c set athlete_ids=array(select jsonb_array_elements_text(new.structured_data->'v4_athlete_ids'))
      where c.id=new.capture_id and c.organisation_id=new.organisation_id
        and c.athlete_ids is distinct from array(select jsonb_array_elements_text(new.structured_data->'v4_athlete_ids'));
  end if;
  return new;
end $f$;
revoke all on function public.msos_capture_tagged_swimmers() from public,anon,authenticated;
drop trigger if exists msos_capture_tagged_swimmers on public.session_transcriptions;
create trigger msos_capture_tagged_swimmers after insert or update on public.session_transcriptions for each row execute function public.msos_capture_tagged_swimmers();
update public.captures c set athlete_ids=array(select jsonb_array_elements_text(t.structured_data->'v4_athlete_ids')) from public.session_transcriptions t
  where t.capture_id=c.id and t.organisation_id=c.organisation_id and t.purpose='v4_evidence_identity' and jsonb_typeof(t.structured_data->'v4_athlete_ids')='array' and c.athlete_ids is null;

-- Was this capture tagged to this swimmer? By name, or one of several named -- unless the Roll says they weren't there.
create or replace function public.msos_capture_is_for(c public.captures, ath text) returns boolean language sql stable set search_path to 'public' as $f$
  select coalesce(c.athlete_id=ath,false) or (ath=any(coalesce(c.athlete_ids,'{}')) and (cardinality(c.athlete_ids)=1
    or not exists(select 1 from public.attendance t where t.session_id=c.session_id and t.athlete_id=ath and t.status='absent')))
$f$;
revoke all on function public.msos_capture_is_for(public.captures,text) from public,anon,authenticated;

create or replace function public.msos_swimmer_media_path(p_device_token text, p_capture_id text)
returns text language plpgsql stable security definer set search_path to 'public','extensions','auth' as $function$
declare ath text; path text;
begin
  if coalesce(p_device_token,'')<>'' then
    select d.athlete_id into ath from public.msos_swimmer_devices d where d.token_hash=encode(digest(p_device_token,'sha256'),'hex') and d.revoked_at is null;
  elsif auth.uid() is not null then select a.id into ath from public.athletes a where a.linked_user_id=auth.uid(); end if;
  if ath is null then raise exception 'Swimmer access invalid or revoked'; end if;
  select c.media_path into path from public.captures c where c.id=p_capture_id and c.audience in ('shared','swimmer') and public.msos_capture_is_for(c,ath)
    and c.organisation_id=(select a.organisation_id from public.athletes a where a.id=ath);
  return path;
end $function$;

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
    select jsonb_build_object('id',c.id,'type',lower(coalesce(c.capture_type,'text')),'group',c.athlete_id is null and coalesce(cardinality(c.athlete_ids),0)<>1,
      'tagged',public.msos_capture_is_for(c,ath.id),'session_id',c.session_id,
      'block',(select b.title from public.session_blocks b where b.id=c.session_block_id),'at',c.created_at,
      'has_media',c.media_path is not null and public.msos_capture_is_for(c,ath.id),
      'text',coalesce((select string_agg(l,E'\n' order by n) from regexp_split_to_table(case when coalesce(c.swimmer_text,'')<>'' then c.swimmer_text
          else concat_ws(E'\n',nullif(c.text_content,''),nullif(c.note,'')) end,E'\n') with ordinality t(l,n)
        where not exists(select 1 from public.athletes o where o.organisation_id=ath.organisation_id and o.id<>ath.id
          and length(split_part(trim(o.full_name),' ',1))>2 and lower(split_part(trim(o.full_name),' ',1))<>own
          and position(split_part(trim(o.full_name),' ',1) in l)>0
          and l ~ ('\m'||regexp_replace(split_part(trim(o.full_name),' ',1),'([^[:alnum:]])','\\\1','g')||'\M'))),'')) x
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
