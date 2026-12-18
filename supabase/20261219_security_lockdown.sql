-- 19 Dec 2026 security lockdown (Claude, with Andy's go-ahead).
-- 1. Signed-in-only RPCs: no longer runnable by the anonymous (not signed in) role.
--    Each already refused anonymous callers inside its body; this removes the door entirely.
--    Left open to anon on purpose: the device-token / link-token functions the swimmer app,
--    parent link and pool TV use (msos_swimmer_*, msos_claim_swimmer_invite, msos_parent_snapshot,
--    msos_tv_frame, msos_tv_pair_request) and two harmless checks used by table policies
--    (is_org_member_coach, mclay_my_membership), which return nothing for anon.
do $$
declare f text;
begin
  foreach f in array array[
    'public.mclay_accept_assistant_invite(text)',
    'public.mclay_accept_swimmer_invite(text)',
    'public.mclay_chat_roster(uuid)',
    'public.mclay_create_swimmer_invite(uuid,text,text,integer)',
    'public.mclay_decide_swimmer_link_request(uuid,boolean)',
    'public.mclay_join_code_roster(text)',
    'public.mclay_list_swimmer_link_requests(uuid)',
    'public.mclay_org_join_code(uuid)',
    'public.mclay_request_swimmer_link(text,text)',
    'public.mclay_rotate_org_join_code(uuid)',
    'public.mclay_swimmer_portal_snapshot()',
    'public.msos_ack_swimmer_session_action(uuid)',
    'public.msos_owner_swimmer_session_actions(text,text)',
    'public.msos_tv_list(uuid)',
    'public.msos_tv_pair(uuid,text,text)',
    'public.msos_tv_publish(uuid,text,text,jsonb,boolean)',
    'public.msos_tv_revoke(uuid)',
    'public.msos_tv_slot_clear(uuid)',
    'public.msos_tv_slot_put(uuid,text,jsonb)',
    'public.msos_tv_slot_state(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;

-- 2. Live Board feed (every swimmer's work for the session) is for coaches and the TV only,
--    not swimmer accounts. Swimmers get their own work through the swimmer app functions.
drop policy if exists "members read live_broadcast" on public.live_broadcast;
create policy "coaches read live_broadcast" on public.live_broadcast
  for select to authenticated using (public.is_org_member_coach(organisation_id));

-- 3. Chat contact list: swimmers see names and roles, never other members' email addresses.
create or replace function public.mclay_chat_roster(target_org uuid)
 returns table(user_id uuid, display_name text, email text, role text)
 language sql stable security definer
 set search_path to 'public'
as $function$
  select m.user_id, m.display_name,
         case when public.is_org_member_coach(target_org) then m.email else null end,
         m.role
  from public.organisation_members m
  where m.organisation_id = target_org
    and m.active
    and public.is_org_member(target_org)
  order by m.display_name, m.email;
$function$;
revoke execute on function public.mclay_chat_roster(uuid) from public, anon;
grant execute on function public.mclay_chat_roster(uuid) to authenticated, service_role;

-- 4. One-off result import tables from 11 Aug 2026, not used by the app.
--    Rows exported to a JSON file and given to Andy before dropping.
drop table if exists public.mclay_result_backup_20260811;
drop table if exists public.mclay_v3213_snz_results_stage_20260811;

-- 5. Achievements: coaches see all; a swimmer account sees only its own swimmer's.
drop policy if exists athlete_achievements_org_read on public.athlete_achievements;
create policy athlete_achievements_org_read on public.athlete_achievements
  for select to authenticated using (
    public.is_org_member_coach(organisation_id)
    or athlete_id in (select a.id from public.athletes a where a.linked_user_id = auth.uid())
  );
