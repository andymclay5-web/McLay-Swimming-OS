-- 10 Dec 2026 (Andy: "If we input swimmer contact details emails etc can I email them directly via my Gmail? And have
-- a button to call their parents ... if emergency"). Chosen: contacts come in by spreadsheet import; the head coach
-- sees everything; assistant coaches get the emergency CALL details only (names + phone numbers), never emails.
--
-- Contacts live in their own table, not on athletes: athletes is readable by every coach in the club
-- (is_org_member_coach), so an email column there would reach assistants too. Here the table itself is head-coach
-- only, and assistants read through one narrow function that returns names and phones and nothing else.
-- Swimmers and parents never reach this table (not in any swimmer/parent payload or policy).

create table if not exists public.athlete_contacts (
  athlete_id text primary key references public.athletes(id) on delete cascade,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  swimmer_email text,
  swimmer_phone text,
  parent1_name text,
  parent1_phone text,
  parent1_email text,
  parent2_name text,
  parent2_phone text,
  parent2_email text,
  source text,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists athlete_contacts_org_idx on public.athlete_contacts(organisation_id);

alter table public.athlete_contacts enable row level security;

drop policy if exists athlete_contacts_owner_select on public.athlete_contacts;
drop policy if exists athlete_contacts_owner_insert on public.athlete_contacts;
drop policy if exists athlete_contacts_owner_update on public.athlete_contacts;
drop policy if exists athlete_contacts_owner_delete on public.athlete_contacts;
create policy athlete_contacts_owner_select on public.athlete_contacts for select to authenticated using (public.mclay_is_owner(organisation_id));
create policy athlete_contacts_owner_insert on public.athlete_contacts for insert to authenticated with check (
  public.mclay_is_owner(organisation_id)
  and exists (select 1 from public.athletes a where a.id = athlete_id and a.organisation_id = athlete_contacts.organisation_id));
create policy athlete_contacts_owner_update on public.athlete_contacts for update to authenticated using (public.mclay_is_owner(organisation_id)) with check (
  public.mclay_is_owner(organisation_id)
  and exists (select 1 from public.athletes a where a.id = athlete_id and a.organisation_id = athlete_contacts.organisation_id));
create policy athlete_contacts_owner_delete on public.athlete_contacts for delete to authenticated using (public.mclay_is_owner(organisation_id));

revoke all on public.athlete_contacts from anon;
grant select, insert, update, delete on public.athlete_contacts to authenticated;

-- Emergency call details for any coach in the club (head coach and assistants): names and phone numbers only.
create or replace function public.mclay_emergency_contacts(target_org uuid)
returns table(athlete_id text, swimmer_phone text, parent1_name text, parent1_phone text, parent2_name text, parent2_phone text)
language sql stable security definer set search_path to 'public'
as $$
  select c.athlete_id, c.swimmer_phone, c.parent1_name, c.parent1_phone, c.parent2_name, c.parent2_phone
  from public.athlete_contacts c
  where c.organisation_id = target_org and public.is_org_member_coach(target_org);
$$;
revoke all on function public.mclay_emergency_contacts(uuid) from public, anon;
grant execute on function public.mclay_emergency_contacts(uuid) to authenticated;
