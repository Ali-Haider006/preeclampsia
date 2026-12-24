-- Fictional test cases and tester feedback. No real patient data belongs in this database.
create table if not exists public.test_cases (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  study_id text not null,
  input jsonb not null,
  result text not null check (result in ('up', 'review', 'none')),
  secs integer,
  aspirin boolean not null default false,
  outcome text not null default 'pending' check (outcome in ('pending', 'none', 'term', 'preterm')),
  created_at timestamptz not null default now()
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.test_cases enable row level security;
alter table public.feedback enable row level security;

create policy "testers manage their own cases" on public.test_cases
  for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

create policy "testers add feedback" on public.feedback
  for insert to authenticated with check (owner = (select auth.uid()));

create policy "testers read their own feedback" on public.feedback
  for select to authenticated using (owner = (select auth.uid()));

create index if not exists test_cases_owner_idx on public.test_cases (owner);
create index if not exists feedback_owner_idx on public.feedback (owner);
