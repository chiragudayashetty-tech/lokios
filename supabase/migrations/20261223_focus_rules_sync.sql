-- Cross-device sync for LokiOS Focus rules, Topic Notes, Idea Vault, and zero-XP Daily Check-ins.
-- Idempotent & RLS-protected. Safe to run multiple times in Supabase SQL Editor.

create table if not exists public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  weight numeric(6,2),
  sleep numeric(4,2),
  social_min integer,
  other_min integer,
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists daily_checkins_user_date_idx
  on public.daily_checkins (user_id, date desc);

alter table public.daily_checkins enable row level security;

drop policy if exists "daily_checkins_select_own" on public.daily_checkins;
create policy "daily_checkins_select_own" on public.daily_checkins
  for select using (auth.uid() = user_id);

drop policy if exists "daily_checkins_insert_own" on public.daily_checkins;
create policy "daily_checkins_insert_own" on public.daily_checkins
  for insert with check (auth.uid() = user_id);

drop policy if exists "daily_checkins_update_own" on public.daily_checkins;
create policy "daily_checkins_update_own" on public.daily_checkins
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "daily_checkins_delete_own" on public.daily_checkins;
create policy "daily_checkins_delete_own" on public.daily_checkins
  for delete using (auth.uid() = user_id);


create table if not exists public.topic_notes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  topic text not null default 'General',
  title text not null,
  body text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists topic_notes_user_updated_idx
  on public.topic_notes (user_id, updated_at desc);

alter table public.topic_notes enable row level security;

drop policy if exists "topic_notes_select_own" on public.topic_notes;
create policy "topic_notes_select_own" on public.topic_notes
  for select using (auth.uid() = user_id);

drop policy if exists "topic_notes_insert_own" on public.topic_notes;
create policy "topic_notes_insert_own" on public.topic_notes
  for insert with check (auth.uid() = user_id);

drop policy if exists "topic_notes_update_own" on public.topic_notes;
create policy "topic_notes_update_own" on public.topic_notes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "topic_notes_delete_own" on public.topic_notes;
create policy "topic_notes_delete_own" on public.topic_notes
  for delete using (auth.uid() = user_id);


create table if not exists public.focus_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  habit_prog jsonb not null default '{}'::jsonb,
  task_meta jsonb not null default '{}'::jsonb,
  feature_vault jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.focus_state enable row level security;

drop policy if exists "focus_state_select_own" on public.focus_state;
create policy "focus_state_select_own" on public.focus_state
  for select using (auth.uid() = user_id);

drop policy if exists "focus_state_insert_own" on public.focus_state;
create policy "focus_state_insert_own" on public.focus_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "focus_state_update_own" on public.focus_state;
create policy "focus_state_update_own" on public.focus_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
