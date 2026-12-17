-- 18 Dec 2026 (Andy: "Can we add that it checks swim Canterbury for results as well as swiminfo"). Applied live as results_scwc_daily_check.
-- Calls the msos-results-scwc function each morning (supabase/functions/msos-results-scwc), alongside the SwimInfo check.
create or replace function public.msos_results_scwc_tick(p_extra jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path to 'public','extensions' as $f$
declare secret text; rid bigint;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name='msos_results_cron_secret';
  select net.http_post(url:='https://cwoqjxiniuwmslltsfgi.supabase.co/functions/v1/msos-results-scwc',
    headers:=jsonb_build_object('Content-Type','application/json','x-msos-cron',secret),
    body:=jsonb_build_object('organisation_id','9d40beff-e632-414d-9daa-7ee78104ad2a')||coalesce(p_extra,'{}'::jsonb),timeout_milliseconds:=140000) into rid;
  return rid;
end $f$;
revoke all on function public.msos_results_scwc_tick(jsonb) from public,anon,authenticated;
select cron.schedule('msos-results-scwc-daily','5,35 17 * * *',$$select public.msos_results_scwc_tick()$$);
