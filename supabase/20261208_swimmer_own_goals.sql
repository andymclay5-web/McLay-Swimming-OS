-- 8 Dec 2026 (APPLIED live as migration swimmer_own_goals_20261208). Swimmers set and evolve their own goals (event
-- times and process goals) and coaches comment. Same owner as the coach goal: msos_swimmer_goals, one row per swimmer.
--   swimmer_goals jsonb      -- written only by msos_swimmer_goal_save (device token or signed-in swimmer account)
--   coach_goal_comments jsonb-- written only by msos_coach_goal_comment (coach who can see the swimmer)
-- Coaches' phones keep direct insert/update on the coach-goal columns only (column grants).
-- Both portal snapshots return 'goals' = msos_swimmer_goals_for(athlete) {coach_goal, coach_goal_by, goals, comments}.
-- Full function bodies: see the live migration (supabase list_migrations: swimmer_own_goals_20261208).
alter table public.msos_swimmer_goals add column if not exists swimmer_goals jsonb not null default '[]'::jsonb;
alter table public.msos_swimmer_goals add column if not exists swimmer_goals_at timestamptz;
alter table public.msos_swimmer_goals add column if not exists coach_goal_comments jsonb not null default '{}'::jsonb;
revoke insert, update on public.msos_swimmer_goals from authenticated;
grant insert (id, organisation_id, athlete_id, goal, set_by_name, updated_at) on public.msos_swimmer_goals to authenticated;
grant update (id, organisation_id, athlete_id, goal, set_by_name, updated_at) on public.msos_swimmer_goals to authenticated;
