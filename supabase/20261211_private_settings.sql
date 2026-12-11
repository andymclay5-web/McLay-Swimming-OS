-- 11 Dec 2026: server-only settings for edge functions (the Gmail app password for programme/report emails).
-- RLS on with NO policies and no grants to anon/authenticated: only the service role (edge functions) can read it.
-- Values are set directly in the database, never committed here.
create table if not exists public.msos_private_settings (name text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.msos_private_settings enable row level security;
revoke all on public.msos_private_settings from anon, authenticated, public;
