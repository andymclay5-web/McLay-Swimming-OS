-- 18 Dec 2026 (approved by Andy): race notes save to the cloud as 'meet_race_notes'; the allowed list never had it, so they reached no other coach.
alter table public.msos_shared_datasets drop constraint msos_shared_datasets_dataset_type_check;
alter table public.msos_shared_datasets add constraint msos_shared_datasets_dataset_type_check
  check (dataset_type = any (array['season_plan'::text,'weekly_plan'::text,'calendar'::text,'meet_programme'::text,'meet_race_notes'::text]));
