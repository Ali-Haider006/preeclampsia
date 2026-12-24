-- One row per tester and study ID, so saving the same ID again updates it.
alter table public.test_cases add constraint test_cases_owner_study_id_key unique (owner, study_id);
