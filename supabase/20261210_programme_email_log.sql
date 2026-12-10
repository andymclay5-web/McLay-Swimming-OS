-- 10 Dec 2026 (Andy: "send individual programs to all swimmers, a squad or a group or individuals in one go" -- by
-- email). One row per email the msos-send-programmes edge function sends (or fails to): who, how many recipients,
-- the provider's id. Written only by that function (service role); the head coach can read it. No addresses kept here.
create table if not exists public.msos_email_log (
  id bigserial primary key,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  athlete_id text references public.athletes(id) on delete set null,
  kind text not null default 'programme',
  subject text,
  recipient_count int not null default 0,
  status text not null,
  provider_id text,
  error text,
  sent_by uuid,
  sent_at timestamptz not null default now()
);
create index if not exists msos_email_log_org_idx on public.msos_email_log(organisation_id, sent_at desc);
alter table public.msos_email_log enable row level security;
drop policy if exists msos_email_log_owner_select on public.msos_email_log;
create policy msos_email_log_owner_select on public.msos_email_log for select to authenticated using (public.mclay_is_owner(organisation_id));
revoke all on public.msos_email_log from anon;
grant select on public.msos_email_log to authenticated;
