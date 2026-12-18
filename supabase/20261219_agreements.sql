-- 19 Dec 2026 (Andy: privacy statement, swimmer/parent terms and coach agreement agreed to inside MSOS).
-- One record per "I agree": who agreed, to which document and version, for which swimmer or coach, when.
-- Written and read only through the functions below (RLS on, no table policies).
create table if not exists public.msos_agreements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  doc text not null check (doc in ('swimmer_terms','coach_agreement')),
  version integer not null check (version > 0),
  role text not null check (role in ('swimmer','parent','coach')),
  athlete_id text,
  user_id uuid,
  agreed_by_name text not null default '',
  via text not null check (via in ('device','parent_link','account','coach')),
  device_label text not null default '',
  agreed_at timestamptz not null default now(),
  check ((doc = 'coach_agreement') = (user_id is not null and athlete_id is null))
);
create index if not exists msos_agreements_athlete on public.msos_agreements (athlete_id, doc, version);
create index if not exists msos_agreements_user on public.msos_agreements (user_id, doc, version);
alter table public.msos_agreements enable row level security;
revoke all on public.msos_agreements from anon, authenticated;

-- Works out whose agreement this is: a swimmer device (QR link), a parent link, a signed-in swimmer
-- account, or a signed-in coach. Returns athlete/user, organisation, how they got in, and under_13.
create or replace function public.msos_agreement_subject(p_device_token text, p_parent_token text, p_for_coach boolean)
returns table(athlete_id text, user_id uuid, organisation_id uuid, via text, under_13 boolean)
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $$
declare aid text; uid uuid; org uuid; v text;
begin
  if p_for_coach then
    if auth.uid() is null then raise exception 'Sign in first.'; end if;
    select m.organisation_id into org from public.organisation_members m
      where m.user_id = auth.uid() and coalesce(m.active, true) and lower(m.role) not in ('viewer','swimmer')
      order by m.created_at limit 1;
    if org is null then raise exception 'Coach access not found.'; end if;
    return query select null::text, auth.uid(), org, 'coach'::text, false;
    return;
  end if;
  if coalesce(p_device_token,'') <> '' then
    select d.athlete_id into aid from public.msos_swimmer_devices d
      where d.token_hash = encode(digest(p_device_token,'sha256'),'hex') and d.revoked_at is null;
    v := 'device';
  elsif coalesce(p_parent_token,'') <> '' then
    select l.athlete_id into aid from public.msos_parent_links l
      where l.token_hash = encode(digest(p_parent_token,'sha256'),'hex') and l.revoked_at is null and l.expires_at > now();
    v := 'parent_link';
  elsif auth.uid() is not null then
    select a.id into aid from public.athletes a where a.linked_user_id = auth.uid() limit 1;
    v := 'account';
  end if;
  if aid is null then raise exception 'Swimmer access not found.'; end if;
  return query select a.id, null::uuid, a.organisation_id, v,
    (a.date_of_birth is not null and a.date_of_birth > (current_date - interval '13 years')::date)
    from public.athletes a where a.id = aid;
end $$;
revoke execute on function public.msos_agreement_subject(text,text,boolean) from public, anon, authenticated;

-- Has this person agreed? Returns the newest version agreed per document, and whether the swimmer is under 13
-- (so the app asks for a parent). Never returns the date of birth itself.
create or replace function public.msos_agreement_status(p_device_token text default null, p_parent_token text default null, p_for_coach boolean default false)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $$
declare s record; res jsonb;
begin
  select * into s from public.msos_agreement_subject(p_device_token, p_parent_token, p_for_coach);
  select coalesce(jsonb_object_agg(x.doc, x.v), '{}'::jsonb) into res from (
    select g.doc, max(g.version) v from public.msos_agreements g
    where (s.user_id is not null and g.user_id = s.user_id)
       or (s.athlete_id is not null and g.athlete_id = s.athlete_id
           and (s.via <> 'parent_link' or g.role = 'parent'))
    group by g.doc) x;
  return jsonb_build_object('agreed', res, 'under_13', coalesce(s.under_13, false));
end $$;

create or replace function public.msos_agreement_accept(p_doc text, p_version integer, p_role text, p_name text default '',
  p_device_token text default null, p_parent_token text default null, p_device_label text default '')
returns boolean
language plpgsql volatile security definer set search_path to 'public', 'extensions'
as $$
declare s record; nm text := left(btrim(coalesce(p_name,'')), 120);
begin
  if p_doc not in ('swimmer_terms','coach_agreement') then raise exception 'Unknown document.'; end if;
  if coalesce(p_version,0) < 1 or p_version > 1000 then raise exception 'Unknown version.'; end if;
  if p_role not in ('swimmer','parent','coach') then raise exception 'Unknown role.'; end if;
  if (p_doc = 'coach_agreement') <> (p_role = 'coach') then raise exception 'Wrong agreement for this role.'; end if;
  select * into s from public.msos_agreement_subject(p_device_token, p_parent_token, p_doc = 'coach_agreement');
  if s.via = 'parent_link' and p_role <> 'parent' then raise exception 'A parent link can only be agreed to by a parent.'; end if;
  if p_role = 'swimmer' and s.under_13 then raise exception 'A parent or guardian needs to agree for swimmers under 13.'; end if;
  if p_role = 'parent' and length(nm) < 2 then raise exception 'Type the parent or guardian''s name.'; end if;
  insert into public.msos_agreements(organisation_id, doc, version, role, athlete_id, user_id, agreed_by_name, via, device_label)
  values (s.organisation_id, p_doc, p_version, p_role, s.athlete_id, s.user_id, nm, s.via, left(coalesce(p_device_label,''),120));
  return true;
end $$;

-- Owner only: every agreement, plus everyone who has access, so Coach Hub can show who is still waiting.
create or replace function public.msos_agreements_overview(p_org uuid)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $$
begin
  if not public.mclay_is_owner(p_org) then raise exception 'Only the head coach can see agreements.'; end if;
  return jsonb_build_object(
    'agreements', coalesce((select jsonb_agg(jsonb_build_object('doc',g.doc,'version',g.version,'role',g.role,'athlete_id',g.athlete_id,'user_id',g.user_id,
        'name',g.agreed_by_name,'via',g.via,'agreed_at',g.agreed_at) order by g.agreed_at desc)
      from public.msos_agreements g where g.organisation_id = p_org), '[]'::jsonb),
    'swimmers', coalesce((select jsonb_agg(jsonb_build_object('athlete_id',a.id,'name',a.full_name,
        'device', exists(select 1 from public.msos_swimmer_devices d where d.athlete_id=a.id and d.revoked_at is null),
        'account', a.linked_user_id is not null,
        'parent_link', exists(select 1 from public.msos_parent_links l where l.athlete_id=a.id and l.revoked_at is null and l.expires_at>now()))
        order by a.full_name)
      from public.athletes a where a.organisation_id = p_org and (a.linked_user_id is not null
        or exists(select 1 from public.msos_swimmer_devices d where d.athlete_id=a.id and d.revoked_at is null)
        or exists(select 1 from public.msos_parent_links l where l.athlete_id=a.id and l.revoked_at is null and l.expires_at>now()))), '[]'::jsonb),
    'coaches', coalesce((select jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',coalesce(nullif(m.display_name,''),m.email)) order by m.display_name)
      from public.organisation_members m where m.organisation_id = p_org and coalesce(m.active,true)
        and lower(m.role) not in ('owner','head_coach','admin','viewer','swimmer')), '[]'::jsonb));
end $$;

revoke execute on function public.msos_agreement_status(text,text,boolean) from public;
revoke execute on function public.msos_agreement_accept(text,integer,text,text,text,text,text) from public;
revoke execute on function public.msos_agreements_overview(uuid) from public, anon;
grant execute on function public.msos_agreement_status(text,text,boolean) to anon, authenticated, service_role;
grant execute on function public.msos_agreement_accept(text,integer,text,text,text,text,text) to anon, authenticated, service_role;
grant execute on function public.msos_agreements_overview(uuid) to authenticated, service_role;
