-- Saved cases, one row per case a signed-in user keeps. Run once in the Supabase SQL editor.
create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  case_id text not null default '',
  question text not null default '',
  documents jsonb not null default '[]'::jsonb,
  last_trace jsonb,
  created_at timestamptz not null default now()
);

create index if not exists cases_user_created on public.cases (user_id, created_at desc);

alter table public.cases enable row level security;

create policy "read own cases" on public.cases for select using (user_id = auth.uid());
create policy "insert own cases" on public.cases for insert with check (user_id = auth.uid());
create policy "update own cases" on public.cases for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own cases" on public.cases for delete using (user_id = auth.uid());
