-- Swimmer portal: club-scoped instead of one global owner (6 Dec 2026).
-- Additive and reversible. Function signatures are unchanged, so the app needs no change.
-- Before: seven portal functions checked msos_owner_accounts (one global owner, any club's swimmers).
-- After: each check asks whether the caller is owner/head coach/admin of the swimmer's own club
-- (mclay_is_owner), and the four portal tables carry organisation_id, filled from the athlete.
-- Rollback: re-create the previous function bodies (git history of this file's predecessors /
-- supabase/20260824_secure_swimmer_*.sql) and drop the trigger + columns.

create or replace function public.msos_athlete_org(p_athlete_id text)
returns uuid language sql stable security definer set search_path to 'public' as $$
  select organisation_id from public.athletes where id = p_athlete_id
$$;
revoke all on function public.msos_athlete_org(text) from public, anon;
grant execute on function public.msos_athlete_org(text) to authenticated;

alter table public.msos_swimmer_payloads        add column if not exists organisation_id uuid references public.organisations(id);
alter table public.msos_swimmer_invites         add column if not exists organisation_id uuid references public.organisations(id);
alter table public.msos_swimmer_devices         add column if not exists organisation_id uuid references public.organisations(id);
alter table public.msos_swimmer_session_actions add column if not exists organisation_id uuid references public.organisations(id);

update public.msos_swimmer_payloads        t set organisation_id = a.organisation_id from public.athletes a where a.id = t.athlete_id and t.organisation_id is null;
update public.msos_swimmer_invites         t set organisation_id = a.organisation_id from public.athletes a where a.id = t.athlete_id and t.organisation_id is null;
update public.msos_swimmer_devices         t set organisation_id = a.organisation_id from public.athletes a where a.id = t.athlete_id and t.organisation_id is null;
update public.msos_swimmer_session_actions t set organisation_id = a.organisation_id from public.athletes a where a.id = t.athlete_id and t.organisation_id is null;

create or replace function public.msos_portal_fill_org()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.organisation_id is null then
    new.organisation_id := public.msos_athlete_org(new.athlete_id);
  end if;
  return new;
end $$;

drop trigger if exists msos_fill_org on public.msos_swimmer_payloads;
create trigger msos_fill_org before insert or update of athlete_id on public.msos_swimmer_payloads for each row execute function public.msos_portal_fill_org();
drop trigger if exists msos_fill_org on public.msos_swimmer_invites;
create trigger msos_fill_org before insert or update of athlete_id on public.msos_swimmer_invites for each row execute function public.msos_portal_fill_org();
drop trigger if exists msos_fill_org on public.msos_swimmer_devices;
create trigger msos_fill_org before insert or update of athlete_id on public.msos_swimmer_devices for each row execute function public.msos_portal_fill_org();
drop trigger if exists msos_fill_org on public.msos_swimmer_session_actions;
create trigger msos_fill_org before insert or update of athlete_id on public.msos_swimmer_session_actions for each row execute function public.msos_portal_fill_org();

create index if not exists msos_swimmer_payloads_org_idx        on public.msos_swimmer_payloads(organisation_id);
create index if not exists msos_swimmer_invites_org_idx         on public.msos_swimmer_invites(organisation_id);
create index if not exists msos_swimmer_devices_org_idx         on public.msos_swimmer_devices(organisation_id);
create index if not exists msos_swimmer_session_actions_org_idx on public.msos_swimmer_session_actions(organisation_id);

-- Owner of THIS swimmer's club (owner / head_coach / admin, active), not a global owner list.
create or replace function public.msos_require_athlete_owner(p_athlete_id text)
returns void language plpgsql stable security definer set search_path to 'public' as $$
declare org uuid;
begin
  org := public.msos_athlete_org(p_athlete_id);
  if org is null or not public.mclay_is_owner(org) then
    raise exception 'Owner access required';
  end if;
end $$;
revoke all on function public.msos_require_athlete_owner(text) from public, anon;
grant execute on function public.msos_require_athlete_owner(text) to authenticated;

create or replace function public.msos_ack_swimmer_session_action(p_action_id uuid)
 returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare aid text;
begin
  select athlete_id into aid from public.msos_swimmer_session_actions where id = p_action_id;
  if aid is null then return false; end if;
  perform public.msos_require_athlete_owner(aid);
  update public.msos_swimmer_session_actions
  set acknowledged_at=coalesce(acknowledged_at,now()),acknowledged_by=coalesce(acknowledged_by,auth.uid())
  where id=p_action_id;
  return found;
end $function$;

create or replace function public.msos_create_swimmer_invite(p_athlete_id text, p_minutes integer default 15)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare
  raw_token text;
  inv public.msos_swimmer_invites;
begin
  perform public.msos_require_athlete_owner(p_athlete_id);
  if not exists(select 1 from public.msos_swimmer_payloads where athlete_id=p_athlete_id)
    then raise exception 'Publish swimmer payload first'; end if;
  raw_token := encode(gen_random_bytes(32),'hex');
  insert into public.msos_swimmer_invites(athlete_id,token_hash,expires_at,created_by)
  values(p_athlete_id, encode(digest(raw_token,'sha256'),'hex'),
    now() + make_interval(mins => greatest(5,least(coalesce(p_minutes,15),60))), auth.uid())
  returning * into inv;
  return jsonb_build_object('invite_token',raw_token,'expires_at',inv.expires_at,'athlete_id',inv.athlete_id);
end $function$;

create or replace function public.msos_owner_swimmer_access()
 returns table(athlete_id text, devices integer, last_seen_at timestamp with time zone, has_account boolean, last_published_at timestamp with time zone, open_invites integer)
 language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then raise exception 'Owner access required'; end if;
  return query
  with ids as (
    select d.athlete_id from public.msos_swimmer_devices d
    union select p.athlete_id from public.msos_swimmer_payloads p
    union select i.athlete_id from public.msos_swimmer_invites i
    union select a.id from public.athletes a where a.linked_user_id is not null
  ), mine as (
    select ids.athlete_id from ids join public.athletes a on a.id = ids.athlete_id
    where public.mclay_is_owner(a.organisation_id)
  )
  select mine.athlete_id,
    (select count(*)::int from public.msos_swimmer_devices d where d.athlete_id=mine.athlete_id and d.revoked_at is null),
    (select max(d.last_seen_at) from public.msos_swimmer_devices d where d.athlete_id=mine.athlete_id and d.revoked_at is null),
    exists(select 1 from public.athletes a where a.id=mine.athlete_id and a.linked_user_id is not null),
    (select max(p.published_at) from public.msos_swimmer_payloads p where p.athlete_id=mine.athlete_id),
    (select count(*)::int from public.msos_swimmer_invites i where i.athlete_id=mine.athlete_id and i.consumed_at is null and i.expires_at>now())
  from mine;
end $function$;

create or replace function public.msos_owner_swimmer_session_actions(p_athlete_id text, p_session_id text default null::text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  perform public.msos_require_athlete_owner(p_athlete_id);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',a.id,'athlete_id',a.athlete_id,'session_id',a.session_id,'action_type',a.action_type,
      'block_id',a.block_id,'item_id',a.item_id,'payload',a.payload,'created_at',a.created_at,
      'acknowledged_at',a.acknowledged_at
    ) order by a.created_at desc)
    from public.msos_swimmer_session_actions a
    where a.athlete_id=p_athlete_id and (p_session_id is null or a.session_id=p_session_id)
  ),'[]'::jsonb);
end $function$;

create or replace function public.msos_publish_swimmer_payload(p_athlete_id text, p_payload jsonb)
 returns bigint language plpgsql security definer set search_path to 'public' as $function$
declare v bigint;
begin
  if coalesce(trim(p_athlete_id),'')='' then raise exception 'Athlete id required'; end if;
  perform public.msos_require_athlete_owner(p_athlete_id);
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'Payload required'; end if;
  insert into public.msos_swimmer_payloads(athlete_id,payload,published_by,published_at,version)
  values(p_athlete_id,p_payload,auth.uid(),now(),1)
  on conflict(athlete_id) do update set
    payload=public.msos_swimmer_payloads.payload || excluded.payload,
    published_by=excluded.published_by, published_at=now(), version=public.msos_swimmer_payloads.version+1
  returning version into v;
  return v;
end $function$;

create or replace function public.msos_revoke_swimmer_devices(p_athlete_id text)
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  perform public.msos_require_athlete_owner(p_athlete_id);
  update public.msos_swimmer_devices set revoked_at=now()
  where athlete_id=p_athlete_id and revoked_at is null;
  get diagnostics n = row_count;
  return n;
end $function$;

-- msos_bootstrap_owner: nothing checks msos_owner_accounts any more; it no longer grants anything.
-- Kept (not dropped) so any old client call still succeeds, but it now records nothing and
-- cannot block another club's owner with "Owner already established".
create or replace function public.msos_bootstrap_owner()
 returns boolean language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then raise exception 'Sign-in required'; end if;
  return true;
end $function$;
