-- 20 Dec 2026 (Andy: "At this stage I want swimmers to be able to log their own dry land pre swim dry land workout, and gym
-- sessions. This way we can see the impact on training." / "Swimmers log at this stage, measure of time spent but otherwise
-- just keep it separate for now. With the ability to finetune the amount of detail we bring in").
-- One row per thing a swimmer did on land: date, kind (pre-swim / gym / other), minutes, an optional note, and a `detail`
-- jsonb kept empty for now so exercises, sets, reps, weights or effort can be added later without a new table.
-- Written only by the swimmer (msos_swimmer_dryland_save / _delete, device token or signed-in swimmer account), read by
-- the swimmer (msos_swimmer_dryland_list) and by the club's coaches (select policy). Kept apart from swim load.
create table if not exists public.msos_dryland_logs(
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null,
  athlete_id text not null references public.athletes(id) on delete cascade,
  logged_on date not null,
  kind text not null check (kind in ('pre-swim','gym','other')),
  minutes integer not null check (minutes between 1 and 600),
  note text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists msos_dryland_logs_athlete_day on public.msos_dryland_logs(athlete_id, logged_on desc);
create index if not exists msos_dryland_logs_org on public.msos_dryland_logs(organisation_id, logged_on desc);
alter table public.msos_dryland_logs enable row level security;
drop policy if exists "coaches read dryland logs" on public.msos_dryland_logs;
create policy "coaches read dryland logs" on public.msos_dryland_logs for select to authenticated using (public.is_org_member_coach(organisation_id));
revoke all on public.msos_dryland_logs from anon, authenticated;
grant select on public.msos_dryland_logs to authenticated;

create or replace function public.msos_swimmer_dryland_athlete(p_device_token text)
returns text language plpgsql security definer set search_path to 'public','extensions','auth' as $$
declare ath_id text;
begin
  if coalesce(p_device_token,'')<>'' then
    select d.athlete_id into ath_id from public.msos_swimmer_devices d
    where d.token_hash=encode(digest(p_device_token,'sha256'),'hex') and d.revoked_at is null;
  elsif auth.uid() is not null then
    select a.id into ath_id from public.athletes a where a.linked_user_id=auth.uid();
  end if;
  if ath_id is null then raise exception 'Swimmer access invalid or revoked'; end if;
  return ath_id;
end $$;
revoke all on function public.msos_swimmer_dryland_athlete(text) from public, anon, authenticated;

create or replace function public.msos_swimmer_dryland_for(p_athlete_id text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'logged_on',l.logged_on,'kind',l.kind,'minutes',l.minutes,'note',l.note,'detail',l.detail)
    order by l.logged_on desc, l.created_at desc),'[]'::jsonb)
  from public.msos_dryland_logs l where l.athlete_id=p_athlete_id and l.deleted_at is null and l.logged_on>=current_date-120;
$$;
revoke all on function public.msos_swimmer_dryland_for(text) from public, anon, authenticated;

create or replace function public.msos_swimmer_dryland_list(p_device_token text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin return public.msos_swimmer_dryland_for(public.msos_swimmer_dryland_athlete(p_device_token)); end $$;

create or replace function public.msos_swimmer_dryland_save(p_device_token text, p_log jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare ath_id text; org uuid; lid uuid; d date; k text; mins int;
begin
  ath_id:=public.msos_swimmer_dryland_athlete(p_device_token);
  if p_log is null or jsonb_typeof(p_log)<>'object' then raise exception 'Log must be an object'; end if;
  d:=coalesce(nullif(p_log->>'logged_on','')::date,current_date);
  if d>current_date+1 or d<current_date-120 then raise exception 'Pick a date in the last four months'; end if;
  k:=case when p_log->>'kind' in ('pre-swim','gym','other') then p_log->>'kind' else 'other' end;
  mins:=nullif(p_log->>'minutes','')::int;
  if mins is null or mins<1 or mins>600 then raise exception 'How many minutes? (1 to 600)'; end if;
  select organisation_id into org from public.athletes where id=ath_id;
  lid:=nullif(p_log->>'id','')::uuid;
  if lid is not null and exists(select 1 from public.msos_dryland_logs where id=lid and athlete_id=ath_id) then
    update public.msos_dryland_logs set logged_on=d,kind=k,minutes=mins,note=nullif(left(btrim(coalesce(p_log->>'note','')),400),''),
      detail=case when jsonb_typeof(p_log->'detail')='object' then p_log->'detail' else detail end,updated_at=now(),deleted_at=null
    where id=lid and athlete_id=ath_id;
  else
    insert into public.msos_dryland_logs(organisation_id,athlete_id,logged_on,kind,minutes,note,detail)
    values(org,ath_id,d,k,mins,nullif(left(btrim(coalesce(p_log->>'note','')),400),''),case when jsonb_typeof(p_log->'detail')='object' then p_log->'detail' else '{}'::jsonb end);
  end if;
  return public.msos_swimmer_dryland_for(ath_id);
end $$;

create or replace function public.msos_swimmer_dryland_delete(p_device_token text, p_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare ath_id text;
begin
  ath_id:=public.msos_swimmer_dryland_athlete(p_device_token);
  update public.msos_dryland_logs set deleted_at=now(),updated_at=now() where id=p_id and athlete_id=ath_id;
  return public.msos_swimmer_dryland_for(ath_id);
end $$;

revoke all on function public.msos_swimmer_dryland_list(text) from public;
revoke all on function public.msos_swimmer_dryland_save(text,jsonb) from public;
revoke all on function public.msos_swimmer_dryland_delete(text,uuid) from public;
grant execute on function public.msos_swimmer_dryland_list(text) to anon, authenticated;
grant execute on function public.msos_swimmer_dryland_save(text,jsonb) to anon, authenticated;
grant execute on function public.msos_swimmer_dryland_delete(text,uuid) to anon, authenticated;
