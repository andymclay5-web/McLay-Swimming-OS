-- McLay Swimming OS · 6 Dec 2026
-- Lets meet race notes (talk-throughs, race summaries, race prep) save to the cloud.
--
-- Why: every race note from the Jasi Christmas Cracker was rejected by the cloud with
--   "null value in column session_id of relation captures violates not-null constraint"
-- A race isn't a training session, so race notes have no session_id. The access rules on this table
-- already allow that (they check "session_id IS NULL OR ..."); only this column setting blocked it.
--
-- Safe: it changes no existing row and removes no data. Notes still waiting on the phone upload on the
-- app's next retry once this has run.
--
-- How to run: Supabase dashboard -> SQL Editor -> New query -> paste this whole file -> Run.

alter table public.captures alter column session_id drop not null;
